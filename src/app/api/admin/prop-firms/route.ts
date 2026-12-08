import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { propFirmConfigSchema } from '@/lib/validation/schemas';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized', status: 401 as const, supabase, user: null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return { error: 'Forbidden: Admin role required', status: 403 as const, supabase, user };
  }

  return { error: null, status: 200 as const, supabase, user };
}

export async function POST(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const check = await requireAdmin();
  if (check.error || !check.user) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = propFirmConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid prop firm payload' },
      { status: 400 }
    );
  }

  const payload = { ...parsed.data };
  delete payload.id;
  const { data, error } = await check.supabase
    .from('prop_firm_configs')
    .insert({
      ...payload,
      last_verified: payload.last_verified ?? new Date().toISOString().slice(0, 10),
      updated_by: check.user.id,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ firm: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!getSupabaseConfig().isConfigured) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const check = await requireAdmin();
  if (check.error || !check.user) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = propFirmConfigSchema.safeParse(body);
  if (!parsed.success || !parsed.data.id) {
    return NextResponse.json(
      { error: 'Valid firm id and configuration fields are required' },
      { status: 400 }
    );
  }

  const { id, ...rest } = parsed.data;
  const { data, error } = await check.supabase
    .from('prop_firm_configs')
    .update({
      ...rest,
      last_verified: rest.last_verified ?? new Date().toISOString().slice(0, 10),
      updated_by: check.user.id,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ firm: data });
}
