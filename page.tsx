import { createClient } from "@/lib/supabase/server";
import AuthScreen from "@/components/AuthScreen";
import Dashboard from "@/components/Dashboard";

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <AuthScreen />;
  const metadataUsername = typeof user.user_metadata?.username === "string" ? user.user_metadata.username.trim() : "";
  const { data: profile } = await supabase.from("profiles").select("username,streak,last_login_date").eq("id", user.id).maybeSingle();
  const profileUsername = typeof profile?.username === "string" ? profile.username.trim() : "";
  const emailPrefix = user.email?.split("@")[0] ?? "Pengguna";
  const username = metadataUsername || (profileUsername && profileUsername.toLowerCase() !== emailPrefix.toLowerCase() ? profileUsername : "") || profileUsername || emailPrefix;
  return <Dashboard email={user.email ?? ""} username={username} streak={profile?.streak ?? 1} />;
}
