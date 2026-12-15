export default function SetupNotice() {
  return (
    <div className="note">
      Supabase isn&apos;t set up yet. Copy <code>.env.local.example</code> to{" "}
      <code>.env.local</code>, add your project URL and key, then restart{" "}
      <code>npm run dev</code>. See the README for the steps.
    </div>
  );
}
