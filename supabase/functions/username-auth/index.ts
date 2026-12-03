import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://katuord.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}
function validOrigin(origin: string | null) {
  return !origin || origin === allowedOrigin ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
}
async function syntheticEmail(usernameKey: string) {
  const hex = await sha256Hex(usernameKey);
  return `u-${hex.slice(0, 40)}@username.islandsrng.invalid`;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!validOrigin(req.headers.get("origin"))) return json({ error: "Origin not allowed" }, 403);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Auth service unavailable" }, 500);

  let body: { action?: string; username?: string; password?: string; new_username?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }

  const username = String(body.username ?? "").normalize("NFC").trim();
  const usernameKey = username.toLocaleLowerCase("en-US");
  const password = String(body.password ?? "");
  const action = body.action;

  if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(username)) {
    return json({ error: "ユーザー名は3〜20文字。日本語・英数字・_・- が使えます。" }, 400);
  }
  if (password.length < 8 || password.length > 128) {
    return json({ error: "パスワードは8〜128文字で入力してください。" }, 400);
  }
  if (action !== "signup" && action !== "login" && action !== "change_username") return json({ error: "Invalid action" }, 400);
  const newUsername = String(body.new_username ?? "").normalize("NFC").trim();
  const newUsernameKey = newUsername.toLocaleLowerCase("en-US");
  if (action === "change_username" && !/^[\\p{L}\\p{N}_-]{3,20}$/u.test(newUsername)) {
    return json({ error: "新しいユーザー名は3〜20文字。日本語・英数字・_・- が使えます。" }, 400);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const ip = (req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim().slice(0, 100);
  const limiterKeys = [
    await sha256Hex("ip:" + ip),
    await sha256Hex("username:" + usernameKey + "|ip:" + ip)
  ];
  for (const p_identity_key of limiterKeys) {
    const { data, error } = await admin.rpc("consume_username_auth_attempt", { p_identity_key });
    if (error) return json({ error: "認証サービスが一時的に利用できません。" }, 503);
    if (data !== true) return json({ error: "試行回数が多すぎます。15分ほど待ってから再度お試しください。" }, 429);
  }

  if (action === "change_username") {
    // Resolve current login alias and verify the supplied password before changing
    // either the Auth email alias or the private lookup key.
    const { data: alias, error: aliasError } = await admin
      .from("username_login_lookup").select("user_id")
      .eq("username_key", usernameKey).maybeSingle();
    if (aliasError || !alias) return json({ error: "現在のusernameまたはパスワードが違います。" }, 401);

    const { data: account, error: accountError } = await admin.auth.admin.getUserById(alias.user_id);
    if (accountError || !account.user?.email) return json({ error: "アカウント情報を確認できませんでした。" }, 401);

    const verifyResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": anonKey },
      body: JSON.stringify({ email: account.user.email, password })
    });
    const verified = await verifyResponse.json();
    if (!verifyResponse.ok || verified.user?.id !== alias.user_id) {
      return json({ error: "現在のusernameまたはパスワードが違います。" }, 401);
    }

    if (newUsernameKey === usernameKey) {
      return json({ error: "現在と同じusernameです。" }, 400);
    }
    const { data: taken, error: takenError } = await admin
      .from("username_login_lookup").select("user_id")
      .eq("username_key", newUsernameKey).maybeSingle();
    if (takenError) return json({ error: "新しいusernameを確認できませんでした。" }, 500);
    if (taken && taken.user_id !== alias.user_id) return json({ error: "このusernameは既に使われています。" }, 409);

    const oldEmail = account.user.email;
    const oldMetadata = account.user.user_metadata || {};
    const newEmail = await syntheticEmail(newUsernameKey);
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(alias.user_id, {
      email: newEmail,
      email_confirm: true,
      user_metadata: { ...oldMetadata, username: newUsername, login_mode: "username" }
    });
    if (authUpdateError) {
      return json({ error: authUpdateError.message?.includes("already") ?
        "このusernameは既に使われています。" : "ログインusernameを変更できませんでした。" }, 400);
    }

    const { error: lookupUpdateError } = await admin
      .from("username_login_lookup").update({ username_key: newUsernameKey }).eq("user_id", alias.user_id);
    if (lookupUpdateError) {
      await admin.auth.admin.updateUserById(alias.user_id, {
        email: oldEmail, email_confirm: true, user_metadata: oldMetadata
      });
      return json({ error: "usernameの登録情報を更新できませんでした。変更は取り消しました。" }, 500);
    }

    const { error: profileUpdateError } = await admin
      .from("profiles").update({ username: newUsername, updated_at: new Date().toISOString() })
      .eq("id", alias.user_id);
    if (profileUpdateError) {
      await admin.from("username_login_lookup").update({ username_key: usernameKey }).eq("user_id", alias.user_id);
      await admin.auth.admin.updateUserById(alias.user_id, {
        email: oldEmail, email_confirm: true, user_metadata: oldMetadata
      });
      return json({ error: "プロフィールのusername更新に失敗したため、変更を取り消しました。" }, 500);
    }

    const newSessionResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": anonKey },
      body: JSON.stringify({ email: newEmail, password })
    });
    const newSession = await newSessionResponse.json();
    if (!newSessionResponse.ok || !newSession.access_token || !newSession.refresh_token) {
      return json({ success: true, username: newUsername, reauthentication_required: true });
    }
    return json({ success: true, username: newUsername, session: {
      access_token: newSession.access_token,
      refresh_token: newSession.refresh_token,
      token_type: newSession.token_type,
      expires_in: newSession.expires_in,
      expires_at: newSession.expires_at,
      user: newSession.user
    } });
  }

  let email: string;
  if (action === "signup") {
    const { data: existing, error: lookupError } = await admin
      .from("username_login_lookup").select("user_id")
      .eq("username_key", usernameKey).maybeSingle();
    if (lookupError) return json({ error: "アカウント情報を確認できませんでした。" }, 500);
    if (existing) return json({ error: "このユーザー名は既に使われています。" }, 409);

    email = await syntheticEmail(usernameKey);
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { username, login_mode: "username" }
    });
    if (createError || !created.user) {
      return json({ error: createError?.message?.includes("duplicate") ?
        "このユーザー名は既に使われています。" : "アカウントを作成できませんでした。入力内容を確認してください。" }, 400);
    }
  } else {
    const { data: alias, error: lookupError } = await admin
      .from("username_login_lookup").select("user_id")
      .eq("username_key", usernameKey).maybeSingle();
    if (lookupError || !alias) return json({ error: "ユーザー名またはパスワードが違います。" }, 401);
    const { data: account, error: accountError } = await admin.auth.admin.getUserById(alias.user_id);
    if (accountError || !account.user?.email) return json({ error: "ユーザー名またはパスワードが違います。" }, 401);
    email = account.user.email;
  }

  const authResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "apikey": anonKey },
    body: JSON.stringify({ email, password })
  });
  const session = await authResponse.json();
  if (!authResponse.ok || !session.access_token || !session.refresh_token) {
    return json({ error: "ログインできませんでした。ユーザー名またはパスワードを確認してください。" }, 401);
  }

  return json({ session: {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    token_type: session.token_type,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    user: session.user
  } });
});