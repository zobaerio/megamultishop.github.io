import { useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Lock, MailCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { checkPasswordStrength, isStrongPassword } from "@/lib/authValidation";

export default function DashboardSecurity() {
  const { user, updatePassword, signOut } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const strength = checkPasswordStrength(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStrongPassword(password)) {
      toast.error(strength.problems[0]);
      return;
    }
    if (password !== confirm) {
      toast.error("পাসওয়ার্ড দুটি মিলছে না");
      return;
    }
    setSaving(true);
    const { error } = await updatePassword(password);
    setSaving(false);
    if (error) {
      toast.error(error.message ?? "পাসওয়ার্ড পরিবর্তন হয়নি");
      return;
    }
    setPassword("");
    setConfirm("");
    toast.success("পাসওয়ার্ড আপডেট হয়েছে");
  };

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-xl border border-border p-4 sm:p-5 shadow-card space-y-3">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <Lock className="w-4 h-4 text-primary" /> পাসওয়ার্ড পরিবর্তন
        </h2>
        <form onSubmit={submit} className="space-y-3 max-w-md">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="নতুন পাসওয়ার্ড"
            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
          />
          {password && (
            <p className="text-xs text-muted-foreground">শক্তি: {strength.label}</p>
          )}
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="আবার লিখুন"
            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} সেভ করুন
          </button>
        </form>
      </div>

      <div className="bg-card rounded-xl border border-border p-4 sm:p-5 shadow-card space-y-2">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary" /> অ্যাকাউন্ট সিকিউরিটি
        </h2>
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <MailCheck className="w-4 h-4" />
          ইমেইল ভেরিফিকেশন:{" "}
          <span className={user?.email_confirmed_at ? "text-success" : "text-warning"}>
            {user?.email_confirmed_at ? "ভেরিফাইড" : "অপেক্ষমাণ"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          সাইন-ইন ইমেইল: {user?.email}
        </p>
        <button
          onClick={() => signOut()}
          className="mt-2 px-4 py-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted"
        >
          এই ডিভাইস থেকে লগআউট
        </button>
      </div>
    </div>
  );
}
