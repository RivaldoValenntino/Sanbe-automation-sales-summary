import { supabase, isSupabaseConfigured } from './supabase.js';
import {
  SEED_PRODUCTS,
  SEED_HOSPITALS,
  SEED_DISCOUNTS,
  SEED_MAPPINGS,
  SEED_DOCTORS,
  SEED_HOSPITAL_DOCTORS,
} from '../data/seedData.js';
import { normalizeDoctorKey, normalizeName } from './pasteParser.js';

const STORAGE_KEY = 'sistem_sanbe_local_db_v4';
const OLD_STORAGE_KEYS = ['sistem_sanbe_local_db_v3', 'sistem_sanbe_local_db_v2'];

function makeLocalId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadLocalDb() {
  try {
    const rawCurrent = localStorage.getItem(STORAGE_KEY);
    if (rawCurrent) {
      const parsed = JSON.parse(rawCurrent);
      return {
        products: parsed.products?.length ? parsed.products : [...SEED_PRODUCTS],
        hospitals: parsed.hospitals?.length ? parsed.hospitals : [...SEED_HOSPITALS],
        mappings: parsed.mappings?.length ? parsed.mappings : [...SEED_MAPPINGS],
        discounts: parsed.discounts?.length ? parsed.discounts : [...SEED_DISCOUNTS],
        doctors: parsed.doctors?.length ? parsed.doctors : [...SEED_DOCTORS],
        hospitalDoctors: parsed.hospitalDoctors?.length
          ? parsed.hospitalDoctors
          : [...SEED_HOSPITAL_DOCTORS],
        recaps: parsed.recaps || [],
      };
    }
    // Migrasi recaps & mapping lama dari v3/v2 sambil memperbarui Masterlist BF1 terbaru
    const legacyRaw = OLD_STORAGE_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    if (legacyRaw) {
      const oldParsed = JSON.parse(legacyRaw);
      const mergedRecaps = oldParsed.recaps || [];
      const customMaps = oldParsed.mappings || [];
      const seenMapKeys = new Set(SEED_MAPPINGS.map((m) => `${m.hospital_id}|${m.normalized_name}`));
      const extraMaps = customMaps.filter(
        (m) => !seenMapKeys.has(`${m.hospital_id}|${m.normalized_name}`)
      );
      const upgraded = {
        products: [...SEED_PRODUCTS],
        hospitals: [...SEED_HOSPITALS],
        mappings: [...SEED_MAPPINGS, ...extraMaps],
        discounts: [...SEED_DISCOUNTS],
        doctors: [...SEED_DOCTORS],
        hospitalDoctors: [...SEED_HOSPITAL_DOCTORS],
        recaps: mergedRecaps,
      };
      saveLocalDb(upgraded);
      return upgraded;
    }
  } catch {
    // fallback ke seed
  }
  const initial = {
    products: [...SEED_PRODUCTS],
    hospitals: [...SEED_HOSPITALS],
    mappings: [...SEED_MAPPINGS],
    discounts: [...SEED_DISCOUNTS],
    doctors: [...SEED_DOCTORS],
    hospitalDoctors: [...SEED_HOSPITAL_DOCTORS],
    recaps: [],
  };
  saveLocalDb(initial);
  return initial;
}

function saveLocalDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Gagal menyimpan ke localStorage:', err);
  }
}

async function fetchPagedTable(table, buildQuery, pageSize = 1000) {
  const all = [];
  let from = 0;
  while (true) {
    const q = buildQuery(supabase.from(table)).range(from, from + pageSize - 1);
    const { data, error } = await q;
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

export async function fetchAllData() {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    return { mode: 'local', ...db };
  }

  try {
    const [products, hospitals, mappings, discounts, doctors, hospitalDoctors, recaps] =
      await Promise.all([
        fetchPagedTable('sanbe_products', (q) => q.select('*').order('no_urut', { ascending: true })),
        fetchPagedTable('hospitals', (q) =>
          q.select('*').order('is_priority', { ascending: false }).order('name', { ascending: true })
        ),
        fetchPagedTable('hospital_drug_mappings', (q) =>
          q.select('*').order('hospital_item_name', { ascending: true })
        ),
        fetchPagedTable('hospital_discounts', (q) =>
          q.select('*').order('discount_item_name', { ascending: true })
        ),
        fetchPagedTable('doctors', (q) => q.select('*').order('full_name', { ascending: true })),
        fetchPagedTable('hospital_doctors', (q) =>
          q.select('*').order('hospital_doctor_name', { ascending: true })
        ),
        fetchPagedTable('sales_recaps', (q) =>
          q.select('*, sales_recap_items(*)').order('created_at', { ascending: false })
        ),
      ]);

    const isEmptyDb = (products?.length || 0) === 0 || (hospitals?.length || 0) === 0;
    if (isEmptyDb) {
      return {
        mode: 'supabase_unseeded',
        products: [...SEED_PRODUCTS],
        hospitals: [...SEED_HOSPITALS],
        mappings: [...SEED_MAPPINGS],
        discounts: [...SEED_DISCOUNTS],
        doctors: [...SEED_DOCTORS],
        hospitalDoctors: [...SEED_HOSPITAL_DOCTORS],
        recaps: [],
      };
    }

    const formattedRecaps = (recaps || []).map((r) => ({
      ...r,
      items: (r.sales_recap_items || []).sort((a, b) => a.line_no - b.line_no),
    }));

    return {
      mode: 'supabase',
      products,
      hospitals,
      mappings,
      discounts,
      doctors,
      hospitalDoctors,
      recaps: formattedRecaps,
    };
  } catch (err) {
    console.error('Error Supabase, fallback ke localStorage:', err);
    const db = loadLocalDb();
    return { mode: 'local_fallback', error: err.message, ...db };
  }
}

export async function seedSupabaseFromApp() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase belum dikonfigurasi di .env');
  }

  const chunk = async (table, rows, conflictCol) => {
    const size = 200;
    for (let i = 0; i < rows.length; i += size) {
      const slice = rows.slice(i, i + size);
      const q = conflictCol
        ? supabase.from(table).upsert(slice, { onConflict: conflictCol })
        : supabase.from(table).upsert(slice);
      const { error } = await q;
      if (error) throw error;
    }
  };

  // 1. Produk & Rumah Sakit & Dokter (menggunakan onConflict aman)
  await chunk('sanbe_products', SEED_PRODUCTS, 'id');

  // Untuk RS & Dokter eksisting yang mungkin punya UUID berbeda, hindari mengubah PK `id`
  const existingHosps = await fetchPagedTable('hospitals', (q) => q.select('id, code'));
  const hospIdByCode = new Map(existingHosps.map((h) => [h.code, h.id]));
  const hospsPayload = SEED_HOSPITALS.map((h) => ({
    ...h,
    id: hospIdByCode.get(h.code) || h.id,
  }));
  await chunk('hospitals', hospsPayload, 'code');

  const syncedHosps = await fetchPagedTable('hospitals', (q) => q.select('id, code'));
  const finalHospIdByCode = new Map(syncedHosps.map((h) => [h.code, h.id]));
  const seedHospCodeById = new Map(SEED_HOSPITALS.map((h) => [h.id, h.code]));
  const remapHospId = (seedId) => finalHospIdByCode.get(seedHospCodeById.get(seedId)) || seedId;

  const existingDocs = await fetchPagedTable('doctors', (q) => q.select('id, normalized_key'));
  const docIdByKey = new Map(existingDocs.map((d) => [d.normalized_key, d.id]));
  const docsPayload = SEED_DOCTORS.map((d) => ({
    ...d,
    id: docIdByKey.get(d.normalized_key) || d.id,
  }));
  await chunk('doctors', docsPayload, 'normalized_key');

  const syncedDocs = await fetchPagedTable('doctors', (q) => q.select('id, normalized_key'));
  const finalDocIdByKey = new Map(syncedDocs.map((d) => [d.normalized_key, d.id]));
  const seedDocKeyById = new Map(SEED_DOCTORS.map((d) => [d.id, d.normalized_key]));
  const remapDocId = (seedId) => finalDocIdByKey.get(seedDocKeyById.get(seedId)) || seedId;

  // Remap foreign key IDs agar 100% cocok dengan DB eksisting
  const discountsPayload = SEED_DISCOUNTS.map((d) => ({
    ...d,
    hospital_id: remapHospId(d.hospital_id),
  }));
  await chunk('hospital_discounts', discountsPayload, 'id');

  const mappingsPayload = SEED_MAPPINGS.map((m) => ({
    ...m,
    hospital_id: remapHospId(m.hospital_id),
  }));
  await chunk('hospital_drug_mappings', mappingsPayload, 'hospital_id,normalized_name');

  const hospDocsPayload = SEED_HOSPITAL_DOCTORS.map((hd) => ({
    ...hd,
    hospital_id: remapHospId(hd.hospital_id),
    doctor_id: remapDocId(hd.doctor_id),
  }));
  await chunk('hospital_doctors', hospDocsPayload, 'hospital_id,doctor_id');

  return true;
}

export async function upsertDoctor(doctor) {
  const fullName = String(doctor.full_name || '').trim();
  const normalized_key = doctor.normalized_key || normalizeDoctorKey(fullName) || normalizeName(fullName);
  const payload = {
    full_name: fullName,
    normalized_key,
    specialty: String(doctor.specialty || '').trim(),
    default_nio_code: String(doctor.default_nio_code || '').trim(),
    notes: String(doctor.notes || '').trim(),
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    let saved;
    if (doctor.id) {
      const idx = db.doctors.findIndex((d) => d.id === doctor.id);
      saved = { ...db.doctors[idx], ...payload, id: doctor.id };
      if (idx >= 0) db.doctors[idx] = saved;
      else db.doctors.push(saved);
    } else {
      const existing = db.doctors.find((d) => d.normalized_key === normalized_key);
      if (existing) {
        saved = { ...existing, ...payload };
        const idx = db.doctors.findIndex((d) => d.id === existing.id);
        db.doctors[idx] = saved;
      } else {
        saved = { id: makeLocalId('doc'), created_at: new Date().toISOString(), ...payload };
        db.doctors.push(saved);
      }
    }
    saveLocalDb(db);
    return saved;
  }

  if (doctor.id) {
    const { data, error } = await supabase
      .from('doctors')
      .update(payload)
      .eq('id', doctor.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from('doctors')
    .upsert(payload, { onConflict: 'normalized_key' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteDoctor(id) {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.doctors = db.doctors.filter((d) => d.id !== id);
    db.hospitalDoctors = db.hospitalDoctors.filter((hd) => hd.doctor_id !== id);
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase.from('doctors').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function upsertHospitalDoctor(link) {
  const hospDocName = String(link.hospital_doctor_name || '').trim();
  const aliases = Array.isArray(link.normalized_aliases)
    ? link.normalized_aliases
    : [normalizeName(hospDocName)].filter(Boolean);
  if (hospDocName && !aliases.includes(normalizeName(hospDocName))) {
    aliases.push(normalizeName(hospDocName));
  }

  const payload = {
    hospital_id: link.hospital_id,
    doctor_id: link.doctor_id,
    hospital_doctor_name: hospDocName,
    doctor_seq_code: String(link.doctor_seq_code || '001').trim(),
    normalized_aliases: Array.from(new Set(aliases)),
    nio_template: String(link.nio_template || '').trim(),
    is_active: link.is_active !== false,
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    const idx = db.hospitalDoctors.findIndex(
      (hd) => hd.hospital_id === payload.hospital_id && hd.doctor_id === payload.doctor_id
    );
    let saved;
    if (idx >= 0) {
      const mergedAliases = Array.from(
        new Set([...(db.hospitalDoctors[idx].normalized_aliases || []), ...payload.normalized_aliases])
      );
      saved = { ...db.hospitalDoctors[idx], ...payload, normalized_aliases: mergedAliases };
      db.hospitalDoctors[idx] = saved;
    } else {
      saved = { id: makeLocalId('hd'), created_at: new Date().toISOString(), ...payload };
      db.hospitalDoctors.push(saved);
    }
    saveLocalDb(db);
    return saved;
  }

  const { data, error } = await supabase
    .from('hospital_doctors')
    .upsert(payload, { onConflict: 'hospital_id,doctor_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteHospitalDoctor(id) {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.hospitalDoctors = db.hospitalDoctors.filter((hd) => hd.id !== id);
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase.from('hospital_doctors').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function upsertMapping({
  hospital_id,
  hospital_item_name,
  sanbe_product_id,
  is_ignored = false,
  notes = '',
}) {
  const normalized_name = normalizeName(hospital_item_name);
  const payload = {
    hospital_id,
    hospital_item_name: hospital_item_name.trim(),
    normalized_name,
    sanbe_product_id: is_ignored ? null : sanbe_product_id,
    is_ignored,
    notes,
    updated_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    const idx = db.mappings.findIndex(
      (m) => m.hospital_id === hospital_id && normalizeName(m.hospital_item_name) === normalized_name
    );
    let saved;
    if (idx >= 0) {
      saved = { ...db.mappings[idx], ...payload };
      db.mappings[idx] = saved;
    } else {
      saved = { id: makeLocalId('map'), created_at: new Date().toISOString(), ...payload };
      db.mappings.push(saved);
    }
    saveLocalDb(db);
    return saved;
  }

  const { data, error } = await supabase
    .from('hospital_drug_mappings')
    .upsert(payload, { onConflict: 'hospital_id,normalized_name' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function bulkUpsertMappings(items) {
  if (!items.length) return [];
  const payloads = items.map((it) => ({
    hospital_id: it.hospital_id,
    hospital_item_name: it.hospital_item_name.trim(),
    normalized_name: normalizeName(it.hospital_item_name),
    sanbe_product_id: it.is_ignored ? null : it.sanbe_product_id,
    is_ignored: Boolean(it.is_ignored),
    notes: it.notes || '',
    updated_at: new Date().toISOString(),
  }));

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    const results = [];
    for (const p of payloads) {
      const idx = db.mappings.findIndex(
        (m) => m.hospital_id === p.hospital_id && normalizeName(m.hospital_item_name) === p.normalized_name
      );
      if (idx >= 0) {
        db.mappings[idx] = { ...db.mappings[idx], ...p };
        results.push(db.mappings[idx]);
      } else {
        const created = { id: makeLocalId('map'), created_at: new Date().toISOString(), ...p };
        db.mappings.push(created);
        results.push(created);
      }
    }
    saveLocalDb(db);
    return results;
  }

  const { data, error } = await supabase
    .from('hospital_drug_mappings')
    .upsert(payloads, { onConflict: 'hospital_id,normalized_name' })
    .select();
  if (error) throw error;
  return data;
}

export async function deleteMapping(id) {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.mappings = db.mappings.filter((m) => m.id !== id);
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase.from('hospital_drug_mappings').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function deleteIgnoredMappingsByHospital(hospitalId) {
  if (!hospitalId) return true;
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.mappings = db.mappings.filter(
      (m) => !(m.hospital_id === hospitalId && Boolean(m.is_ignored))
    );
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase
    .from('hospital_drug_mappings')
    .delete()
    .eq('hospital_id', hospitalId)
    .eq('is_ignored', true);
  if (error) throw error;
  return true;
}

export async function upsertProduct(product) {
  const payload = {
    no_urut: Number(product.no_urut || 0),
    nama_obat: String(product.nama_obat || '').trim(),
    nama_pdf: String(product.nama_pdf || product.nama_obat || '').trim().toUpperCase(),
    komposisi: String(product.komposisi || '').trim(),
    kemasan: String(product.kemasan || '').trim(),
    harga_per_box: Number(product.harga_per_box || 0),
    hna: Number(product.hna || 0),
    harga_ppn_satuan: product.harga_ppn_satuan ? Number(product.harga_ppn_satuan) : null,
    mb: String(product.mb || '').trim(),
    is_active: product.is_active !== false,
    updated_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    let saved;
    if (product.id) {
      const idx = db.products.findIndex((p) => p.id === product.id);
      saved = { ...db.products[idx], ...payload, id: product.id };
      if (idx >= 0) db.products[idx] = saved;
      else db.products.push(saved);
    } else {
      const maxId = db.products.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0);
      saved = { ...payload, id: maxId + 1, no_urut: payload.no_urut || maxId + 1 };
      db.products.push(saved);
    }
    saveLocalDb(db);
    return saved;
  }

  if (product.id) {
    const { data, error } = await supabase
      .from('sanbe_products')
      .update(payload)
      .eq('id', product.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.from('sanbe_products').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function upsertHospital(hospital) {
  const payload = {
    code: String(hospital.code || hospital.name || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_'),
    name: String(hospital.name || '').trim(),
    report_title: String(hospital.report_title || `MONITOR SALES APOTEK ${hospital.name || ''}`)
      .trim()
      .toUpperCase(),
    nio_hospital_code: String(hospital.nio_hospital_code || '003R').trim().toUpperCase(),
    default_team_code: String(hospital.default_team_code || 'BF1').trim().toUpperCase(),
    default_user_discount_pct: Number(hospital.default_user_discount_pct ?? 10),
    default_nio_prefix: String(hospital.default_nio_prefix || '003R 031/BF1/A/10').trim(),
    footer_left_code: String(hospital.footer_left_code || '').trim(),
    footer_right_code: String(hospital.footer_right_code || '').trim(),
    is_priority: Boolean(hospital.is_priority),
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    let saved;
    if (hospital.id) {
      const idx = db.hospitals.findIndex((h) => h.id === hospital.id);
      saved = { ...db.hospitals[idx], ...payload, id: hospital.id };
      if (idx >= 0) db.hospitals[idx] = saved;
      else db.hospitals.push(saved);
    } else {
      saved = { ...payload, id: makeLocalId('hosp'), created_at: new Date().toISOString() };
      db.hospitals.push(saved);
    }
    saveLocalDb(db);
    return saved;
  }

  if (hospital.id) {
    const { data, error } = await supabase
      .from('hospitals')
      .update(payload)
      .eq('id', hospital.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.from('hospitals').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function upsertDiscount(discount) {
  const payload = {
    hospital_id: discount.hospital_id,
    sanbe_product_id: discount.sanbe_product_id || null,
    discount_item_name: String(discount.discount_item_name || '').trim().toUpperCase(),
    normalized_name: normalizeName(discount.discount_item_name),
    hna_ref: discount.hna_ref ? Number(discount.hna_ref) : null,
    disc_on_pct: Number(discount.disc_on_pct || 0),
    r4_pct: Number(discount.r4_pct || 0),
    user_pct: Number(discount.user_pct || 0),
    bo_pct: Number(discount.bo_pct || 0),
    tanggal_acc: String(discount.tanggal_acc || '').trim(),
    periode_berlaku: String(discount.periode_berlaku || '').trim(),
  };

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    let saved;
    if (discount.id) {
      const idx = db.discounts.findIndex((d) => d.id === discount.id);
      saved = { ...db.discounts[idx], ...payload, id: discount.id };
      if (idx >= 0) db.discounts[idx] = saved;
      else db.discounts.push(saved);
    } else {
      saved = { ...payload, id: makeLocalId('disc'), created_at: new Date().toISOString() };
      db.discounts.push(saved);
    }
    saveLocalDb(db);
    return saved;
  }

  if (discount.id) {
    const { data, error } = await supabase
      .from('hospital_discounts')
      .update(payload)
      .eq('id', discount.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.from('hospital_discounts').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function deleteDiscount(id) {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.discounts = db.discounts.filter((d) => d.id !== id);
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase.from('hospital_discounts').delete().eq('id', id);
  if (error) throw error;
  return true;
}

export async function saveSalesRecap(header, items) {
  const headerPayload = {
    hospital_id: header.hospital_id,
    doctor_id: header.doctor_id || null,
    doctor_name: String(header.doctor_name || '').trim() || 'Dokter',
    period_label: String(header.period_label || '').trim(),
    nio: String(header.nio || '').trim(),
    discount_pct: Number(header.discount_pct ?? 10),
    total_value: Number(header.total_value || 0),
    total_discounted_base: Number(header.total_discounted_base || 0),
    total_bt: Number(header.total_bt || 0),
    footer_left: String(header.footer_left || ''),
    footer_right: String(header.footer_right || ''),
    show_doctor_footer: header.show_doctor_footer !== false,
    doctor_footer_text: String(header.doctor_footer_text || ''),
    raw_paste_rows: header.raw_paste_rows || [],
    updated_at: new Date().toISOString(),
  };

  const cleanItems = items
    .filter((it) => it.is_included !== false)
    .map((it, idx) => ({
      line_no: idx + 1,
      sanbe_product_id: it.sanbe_product_id || null,
      item_label: it.item_label,
      hna: Number(it.hna || 0),
      unit: Number(it.unit || 0),
      value: Number(it.value || 0),
      is_discounted: Boolean(it.is_discounted),
      user_pct_ref: Number(it.user_pct_ref || 0),
      source_items: it.source_items || [],
    }));

  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    const recapId = header.id || makeLocalId('recap');
    const saved = {
      ...headerPayload,
      id: recapId,
      created_at: header.created_at || new Date().toISOString(),
      items: cleanItems.map((it) => ({ ...it, id: makeLocalId('rit'), recap_id: recapId })),
    };
    const idx = db.recaps.findIndex((r) => r.id === recapId);
    if (idx >= 0) db.recaps[idx] = saved;
    else db.recaps.unshift(saved);
    saveLocalDb(db);
    return saved;
  }

  let savedHeader;
  if (header.id) {
    const { data, error } = await supabase
      .from('sales_recaps')
      .update(headerPayload)
      .eq('id', header.id)
      .select()
      .single();
    if (error) throw error;
    savedHeader = data;
    await supabase.from('sales_recap_items').delete().eq('recap_id', savedHeader.id);
  } else {
    const { data, error } = await supabase
      .from('sales_recaps')
      .insert(headerPayload)
      .select()
      .single();
    if (error) throw error;
    savedHeader = data;
  }

  if (cleanItems.length > 0) {
    const rowsToInsert = cleanItems.map((it) => ({ ...it, recap_id: savedHeader.id }));
    const { data: itemData, error: itemErr } = await supabase
      .from('sales_recap_items')
      .insert(rowsToInsert)
      .select();
    if (itemErr) throw itemErr;
    return { ...savedHeader, items: itemData.sort((a, b) => a.line_no - b.line_no) };
  }

  return { ...savedHeader, items: [] };
}

export async function deleteSalesRecap(id) {
  if (!isSupabaseConfigured) {
    const db = loadLocalDb();
    db.recaps = db.recaps.filter((r) => r.id !== id);
    saveLocalDb(db);
    return true;
  }
  const { error } = await supabase.from('sales_recaps').delete().eq('id', id);
  if (error) throw error;
  return true;
}
