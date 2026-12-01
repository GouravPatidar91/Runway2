import { Hono } from 'hono';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  AZURE_FLUX_ENDPOINT: string;
  AZURE_API_KEY: string;
  ADMIN_TOKEN: string;
}

const app = new Hono<{ Bindings: Env }>();

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string; ext: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URL');
  }
  const contentType = match[1];
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
  };
  return { bytes, contentType, ext: extMap[contentType] || 'png' };
}

function stripDataPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf('base64,');
  return idx >= 0 ? dataUrl.slice(idx + 7) : dataUrl;
}

function bytesToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

function isAuthorized(authHeader: string | undefined, expected: string | undefined): boolean {
  if (!expected || !authHeader) return false;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return token.length > 0 && token === expected;
}

app.use('/api/admin/*', async (c, next) => {
  if (c.req.path === '/api/admin/login') return next();
  if (!isAuthorized(c.req.header('Authorization'), c.env.ADMIN_TOKEN)) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  return next();
});

app.post('/api/admin/login', async (c) => {
  const body = await c.req.json<{ password?: string }>().catch(() => ({}));
  if (!body.password || body.password !== c.env.ADMIN_TOKEN) {
    return c.json({ error: 'Invalid admin password' }, 401);
  }
  return c.json({ ok: true });
});

app.get('/api/media/*', async (c) => {
  const key = c.req.path.replace(/^\/api\/media\//, '');
  if (!key) return c.notFound();
  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  headers.set('Content-Type', obj.httpMetadata?.contentType || 'image/png');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers });
});

app.get('/api/models', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, name, image_key, sort_order, created_at FROM base_models ORDER BY sort_order ASC, created_at ASC'
  ).all();
  const models = (results || []).map((m: Record<string, unknown>) => ({
    id: m.id,
    name: m.name,
    imageUrl: `/api/media/${m.image_key}`,
    sortOrder: m.sort_order,
  }));
  return c.json({ models });
});

app.post('/api/admin/models', async (c) => {
  const body = await c.req.json<{ name?: string; imageDataUrl?: string }>();
  if (!body.name?.trim() || !body.imageDataUrl) {
    return c.json({ error: 'Name and image are required' }, 400);
  }
  const id = crypto.randomUUID();
  const { bytes, contentType, ext } = decodeDataUrl(body.imageDataUrl);
  const key = `models/${id}.${ext}`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType } });
  await c.env.DB.prepare('INSERT INTO base_models (id, name, image_key) VALUES (?, ?, ?)')
    .bind(id, body.name.trim(), key)
    .run();
  return c.json({ model: { id, name: body.name.trim(), imageUrl: `/api/media/${key}` } }, 201);
});

app.delete('/api/admin/models/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT image_key FROM base_models WHERE id = ?').bind(id).first<{ image_key: string }>();
  if (!row) return c.json({ error: 'Model not found' }, 404);
  await c.env.DB.prepare('DELETE FROM base_models WHERE id = ?').bind(id).run();
  await c.env.MEDIA.delete(row.image_key);
  return c.json({ ok: true });
});

app.post('/api/admin/generate', async (c) => {
  if (!c.env.AZURE_API_KEY || !c.env.AZURE_FLUX_ENDPOINT) {
    return c.json({ error: 'Image generation service is not configured' }, 500);
  }
  const body = await c.req.json<{
    baseModelId?: string;
    baseModelDataUrl?: string;
    upperDataUrl?: string;
    bottomDataUrl?: string;
    shoesDataUrl?: string;
    count?: number;
  }>();

  if (!body.upperDataUrl || !body.bottomDataUrl || !body.shoesDataUrl) {
    return c.json({ error: 'Upper, bottom, and shoes images are required' }, 400);
  }

  let baseModelB64 = '';
  if (body.baseModelDataUrl) {
    baseModelB64 = stripDataPrefix(body.baseModelDataUrl);
  } else if (body.baseModelId) {
    const modelRow = await c.env.DB.prepare('SELECT image_key FROM base_models WHERE id = ?')
      .bind(body.baseModelId)
      .first<{ image_key: string }>();
    if (!modelRow) return c.json({ error: 'Base model not found' }, 404);
    const obj = await c.env.MEDIA.get(modelRow.image_key);
    if (!obj) return c.json({ error: 'Base model image not found' }, 404);
    baseModelB64 = bytesToBase64(await obj.arrayBuffer());
  } else {
    return c.json({ error: 'A base model is required' }, 400);
  }

  const count = Math.min(3, Math.max(1, Number(body.count) || 3));
  const poses = [
    'standing straight facing forward, arms relaxed naturally at sides',
    'three-quarter editorial turn looking toward the camera, poised studio stance',
    'relaxed runway stance with one hand casually in pocket and slight weight shift',
  ].slice(0, count);

  const upperB64 = stripDataPrefix(body.upperDataUrl);
  const bottomB64 = stripDataPrefix(body.bottomDataUrl);
  const shoesB64 = stripDataPrefix(body.shoesDataUrl);

  const results: Array<{ id: number; label: string; dataUrl: string }> = [];
  try {
    for (let idx = 0; idx < poses.length; idx++) {
      const poseDesc = poses[idx];
      const prompt = `Full-body studio fashion photo of the person from image 1 ${poseDesc}, head to toe with shoes fully visible at the bottom, wearing the exact upper garment from image 2, the bottoms/trousers from image 3, and the shoes from image 4, isolated on a completely flat pure #FFFFFF white seamless background with no grey gradient and no vignette, sharp editorial lighting.`;
      let res: Response | null = null;
      let errText = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        res = await fetch(c.env.AZURE_FLUX_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${c.env.AZURE_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'FLUX.2-flex',
            prompt,
            input_image: baseModelB64,
            input_image_2: upperB64,
            input_image_3: bottomB64,
            input_image_4: shoesB64,
            width: 768,
            height: 1344,
            output_format: 'png',
            n: 1,
          }),
        });
        if (res.ok) break;
        errText = await res.text();
        if (res.status !== 429 && res.status !== 503) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (!res || !res.ok) {
        return c.json({ error: `Image generation failed for Pose ${idx + 1} (${res?.status || 0})` }, 502);
      }
      const data = await res.json<{ data?: Array<{ b64_json?: string }> }>();
      const b64 = data?.data?.[0]?.b64_json;
      if (!b64) return c.json({ error: `No image returned for Pose ${idx + 1}` }, 502);
      results.push({ id: idx + 1, label: `Pose ${idx + 1}`, dataUrl: `data:image/png;base64,${b64}` });
    }
    return c.json({ poses: results });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Generation failed' }, 500);
  }
});

async function queryLooks(db: D1Database, onlyPublished: boolean) {
  const where = onlyPublished ? 'WHERE is_published = 1' : '';
  const limit = onlyPublished ? 'LIMIT 6' : '';
  const { results: lookRows } = await db
    .prepare(`SELECT * FROM looks ${where} ORDER BY sort_order ASC, created_at DESC ${limit}`)
    .all<Record<string, unknown>>();

  if (!lookRows || !lookRows.length) return [];

  const { results: itemRows } = await db
    .prepare(
      `SELECT li.look_id, li.slot, li.position, li.pin_x, li.pin_y, li.is_new,
              p.id AS product_id, p.title, p.vendor, p.price, p.original_price, p.discount_pct, p.description, p.image_key, p.sizes_json, p.product_url, p.is_shoe
       FROM look_items li
       JOIN products p ON p.id = li.product_id
       ORDER BY li.position ASC`
    )
    .all<Record<string, unknown>>();

  const itemsByLook = new Map<string, Array<Record<string, unknown>>>();
  for (const row of itemRows || []) {
    const lid = String(row.look_id);
    if (!itemsByLook.has(lid)) itemsByLook.set(lid, []);
    itemsByLook.get(lid)!.push(row);
  }

  return lookRows.map((l) => {
    const lid = String(l.id);
    const items = (itemsByLook.get(lid) || []).map((it) => {
      const price = Number(it.price);
      const originalPrice = it.original_price != null ? Number(it.original_price) : price;
      const discountPct = Number(it.discount_pct || 0);
      return {
        id: String(it.product_id),
        slot: String(it.slot),
        name: String(it.title),
        vendor: String(it.vendor),
        price,
        originalPrice,
        discountPct,
        description: String(it.description || ''),
        imageUrl: `/api/media/${it.image_key}`,
        sizes: JSON.parse(String(it.sizes_json || '["S","M","L","XL"]')),
        url: String(it.product_url),
        shoe: Boolean(it.is_shoe),
        isNew: Boolean(it.is_new),
        pin: [Number(it.pin_x), Number(it.pin_y)],
      };
    });
    const newItem = items.find((x) => x.isNew)?.name || null;
    return {
      id: lid,
      name: String(l.title),
      modelUrl: `/api/media/${l.render_image_key}`,
      bundleDiscountPct: Number(l.bundle_discount_pct ?? 10),
      isPublished: Boolean(l.is_published),
      pins: items.map((x) => x.pin),
      new: newItem,
      items,
    };
  });
}

app.get('/api/looks', async (c) => {
  const looks = await queryLooks(c.env.DB, true);
  return c.json({ looks });
});

app.get('/api/admin/looks', async (c) => {
  const looks = await queryLooks(c.env.DB, false);
  return c.json({ looks });
});

interface LookItemInput {
  slot: string;
  name: string;
  vendor: string;
  price?: number;
  originalPrice?: number;
  discountPct?: number;
  description?: string;
  addToShop?: boolean;
  sizes: string[];
  productUrl?: string;
  isShoe?: boolean;
  isNew?: boolean;
  pinX: number;
  pinY: number;
  imageDataUrl: string;
}

app.post('/api/admin/looks', async (c) => {
  const body = await c.req.json<{
    title?: string;
    baseModelId?: string;
    renderDataUrl?: string;
    bundleDiscountPct?: number;
    isPublished?: boolean;
    items?: LookItemInput[];
  }>();

  if (!body.title?.trim() || !body.renderDataUrl || !Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Title, rendered model image, and at least one product item are required' }, 400);
  }

  const lookId = crypto.randomUUID();
  const render = decodeDataUrl(body.renderDataUrl);
  const renderKey = `renders/${lookId}.${render.ext}`;
  await c.env.MEDIA.put(renderKey, render.bytes, { httpMetadata: { contentType: render.contentType } });

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'INSERT INTO looks (id, title, base_model_id, render_image_key, bundle_discount_pct, is_published) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(
      lookId,
      body.title.trim(),
      body.baseModelId || null,
      renderKey,
      Number(body.bundleDiscountPct ?? 10),
      body.isPublished === false ? 0 : 1
    ),
  ];

  for (let i = 0; i < body.items.length; i++) {
    const it = body.items[i];
    const prodId = crypto.randomUUID();
    const itemId = crypto.randomUUID();
    const img = decodeDataUrl(it.imageDataUrl);
    const prodKey = `products/${prodId}.${img.ext}`;
    await c.env.MEDIA.put(prodKey, img.bytes, { httpMetadata: { contentType: img.contentType } });

    const disc = Math.max(0, Math.min(95, Number(it.discountPct) || 0));
    const orig = Number(it.originalPrice ?? it.price) || 0;
    const finalPrice = it.originalPrice != null
      ? Math.round(orig * (1 - disc / 100) * 100) / 100
      : Number(it.price) || 0;
    const sizesJson = JSON.stringify(Array.isArray(it.sizes) && it.sizes.length ? it.sizes : ['S', 'M', 'L', 'XL']);
    const vendor = (it.vendor || 'After House').trim();
    const prodUrl = (it.productUrl || '#').trim();
    const desc = (it.description || '').trim();

    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO products (id, title, vendor, price, original_price, discount_pct, description, image_key, sizes_json, product_url, is_shoe) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        prodId,
        it.name.trim(),
        vendor,
        finalPrice,
        orig,
        disc,
        desc,
        prodKey,
        sizesJson,
        prodUrl,
        it.isShoe ? 1 : 0
      ),
      c.env.DB.prepare(
        'INSERT INTO look_items (id, look_id, product_id, slot, position, pin_x, pin_y, is_new) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        itemId,
        lookId,
        prodId,
        it.slot || `slot-${i + 1}`,
        i + 1,
        Number(it.pinX) || 50,
        Number(it.pinY) || (25 + i * 30),
        it.isNew ? 1 : 0
      )
    );

    if (it.addToShop) {
      const catId = crypto.randomUUID();
      const slotCatMap: Record<string, string> = { upper: 'Upper', bottom: 'Bottom', shoes: 'Footwear' };
      const catName = slotCatMap[String(it.slot || '').toLowerCase()] || (it.isShoe ? 'Footwear' : 'Upper');
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO catalog_products (id, title, vendor, category, price, original_price, discount_pct, description, image_key, sizes_json, product_url, is_new, is_published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(
          catId,
          it.name.trim(),
          vendor,
          catName,
          finalPrice,
          orig,
          disc,
          desc,
          prodKey,
          sizesJson,
          prodUrl,
          it.isNew ? 1 : 0,
          body.isPublished === false ? 0 : 1
        )
      );
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({ id: lookId }, 201);
});

app.patch('/api/admin/looks/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ isPublished?: boolean; title?: string; sortOrder?: number; renderDataUrl?: string }>();
  const updates: string[] = [];
  const vals: unknown[] = [];
  if (typeof body.isPublished === 'boolean') {
    updates.push('is_published = ?');
    vals.push(body.isPublished ? 1 : 0);
  }
  if (typeof body.title === 'string' && body.title.trim()) {
    updates.push('title = ?');
    vals.push(body.title.trim());
  }
  if (typeof body.sortOrder === 'number') {
    updates.push('sort_order = ?');
    vals.push(body.sortOrder);
  }
  if (typeof body.renderDataUrl === 'string' && body.renderDataUrl.startsWith('data:')) {
    const existing = await c.env.DB.prepare('SELECT render_image_key FROM looks WHERE id = ?')
      .bind(id)
      .first<{ render_image_key: string }>();
    if (!existing) return c.json({ error: 'Look not found' }, 404);
    const render = decodeDataUrl(body.renderDataUrl);
    const newKey = `renders/${id}-${Date.now()}.${render.ext}`;
    await c.env.MEDIA.put(newKey, render.bytes, { httpMetadata: { contentType: render.contentType } });
    await c.env.MEDIA.delete(existing.render_image_key);
    updates.push('render_image_key = ?');
    vals.push(newKey);
  }
  if (!updates.length) return c.json({ error: 'No fields to update' }, 400);
  vals.push(id);
  await c.env.DB.prepare(`UPDATE looks SET ${updates.join(', ')} WHERE id = ?`).bind(...vals).run();
  return c.json({ ok: true });
});

app.delete('/api/admin/looks/:id', async (c) => {
  const id = c.req.param('id');
  const look = await c.env.DB.prepare('SELECT render_image_key FROM looks WHERE id = ?')
    .bind(id)
    .first<{ render_image_key: string }>();
  if (!look) return c.json({ error: 'Look not found' }, 404);

  const { results: prodRows } = await c.env.DB.prepare(
    'SELECT p.id, p.image_key FROM look_items li JOIN products p ON p.id = li.product_id WHERE li.look_id = ?'
  )
    .bind(id)
    .all<{ id: string; image_key: string }>();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM look_items WHERE look_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM looks WHERE id = ?').bind(id),
  ];
  for (const p of prodRows || []) {
    stmts.push(c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(p.id));
  }
  await c.env.DB.batch(stmts);

  await c.env.MEDIA.delete(look.render_image_key);
  for (const p of prodRows || []) {
    await c.env.MEDIA.delete(p.image_key);
  }
  return c.json({ ok: true });
});

// Standalone Category-Wise Catalog Products
function mapCatalogRow(p: Record<string, unknown>, forcePublished?: boolean) {
  const price = Number(p.price);
  const originalPrice = p.original_price != null ? Number(p.original_price) : price;
  const discountPct = Number(p.discount_pct || 0);
  return {
    id: String(p.id),
    name: String(p.title),
    vendor: String(p.vendor),
    category: String(p.category),
    price,
    originalPrice,
    discountPct,
    description: String(p.description || ''),
    imageUrl: `/api/media/${p.image_key}`,
    sizes: JSON.parse(String(p.sizes_json || '["S","M","L","XL"]')),
    url: String(p.product_url || '#'),
    isNew: Boolean(p.is_new),
    isPublished: forcePublished ?? Boolean(p.is_published),
  };
}

app.get('/api/catalog', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM catalog_products WHERE is_published = 1 ORDER BY created_at DESC'
  ).all<Record<string, unknown>>();
  return c.json({ products: (results || []).map((p) => mapCatalogRow(p, true)) });
});

app.get('/api/admin/catalog', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM catalog_products ORDER BY created_at DESC'
  ).all<Record<string, unknown>>();
  return c.json({ products: (results || []).map((p) => mapCatalogRow(p)) });
});

app.post('/api/admin/catalog', async (c) => {
  const body = await c.req.json<{
    name?: string;
    vendor?: string;
    category?: string;
    price?: number;
    originalPrice?: number;
    discountPct?: number;
    description?: string;
    sizes?: string[];
    productUrl?: string;
    isNew?: boolean;
    isPublished?: boolean;
    imageDataUrl?: string;
  }>();

  if (!body.name?.trim() || !body.category?.trim() || !body.imageDataUrl) {
    return c.json({ error: 'Product name, category, and image are required' }, 400);
  }

  const id = crypto.randomUUID();
  const img = decodeDataUrl(body.imageDataUrl);
  const key = `catalog/${id}.${img.ext}`;
  await c.env.MEDIA.put(key, img.bytes, { httpMetadata: { contentType: img.contentType } });

  const disc = Math.max(0, Math.min(95, Number(body.discountPct) || 0));
  const orig = Number(body.originalPrice ?? body.price) || 0;
  const finalPrice = body.originalPrice != null
    ? Math.round(orig * (1 - disc / 100) * 100) / 100
    : Number(body.price) || 0;

  const sizes = Array.isArray(body.sizes) && body.sizes.length ? body.sizes : ['S', 'M', 'L', 'XL'];
  await c.env.DB.prepare(
    'INSERT INTO catalog_products (id, title, vendor, category, price, original_price, discount_pct, description, image_key, sizes_json, product_url, is_new, is_published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      id,
      body.name.trim(),
      (body.vendor || 'After House').trim(),
      body.category.trim(),
      finalPrice,
      orig,
      disc,
      (body.description || '').trim(),
      key,
      JSON.stringify(sizes),
      (body.productUrl || '#').trim(),
      body.isNew ? 1 : 0,
      body.isPublished === false ? 0 : 1
    )
    .run();

  return c.json({ id }, 201);
});

app.patch('/api/admin/catalog/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json<{ isPublished?: boolean }>();
  if (typeof body.isPublished !== 'boolean') return c.json({ error: 'Invalid payload' }, 400);
  await c.env.DB.prepare('UPDATE catalog_products SET is_published = ? WHERE id = ?')
    .bind(body.isPublished ? 1 : 0, id)
    .run();
  return c.json({ ok: true });
});

app.delete('/api/admin/catalog/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT image_key FROM catalog_products WHERE id = ?')
    .bind(id)
    .first<{ image_key: string }>();
  if (!row) return c.json({ error: 'Product not found' }, 404);
  await c.env.DB.prepare('DELETE FROM catalog_products WHERE id = ?').bind(id).run();
  await c.env.MEDIA.delete(row.image_key);
  return c.json({ ok: true });
});

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;

