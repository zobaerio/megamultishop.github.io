import { Download } from "lucide-react";
import { toast } from "sonner";
import { useInstallApp } from "@/hooks/useInstallApp";

interface Props {
  className?: string;
  label?: string;
}

export default function AppDownloadButton({ className = "", label = "অ্যাপ ডাউনলোড" }: Props) {
  const { canInstall, promptInstall, isStandalone, isIOS } = useInstallApp();

  if (isStandalone) return null;

  const handleClick = async () => {
    if (canInstall) {
      const accepted = await promptInstall();
      if (accepted) toast.success("অ্যাপ ইনস্টল হয়ে গেছে! 🎉");
      return;
    }
    if (isIOS) {
      toast("সাফারিতে নিচের Share (⬆) বাটনে চাপ দিয়ে Add to Home Screen সিলেক্ট করুন।");
    } else {
      toast("ব্রাউজারের মেনু থেকে Install app অপশনে চাপ দিন।");
    }
  };

  return (
    <button
      onClick={handleClick}
      className={className || "flex items-center gap-1.5 px-3 py-2 bg-gradient-primary text-primary-foreground text-sm font-bold rounded-lg hover:opacity-90 transition-opacity"}
    >
      <Download className="w-4 h-4" />
      {label}
    </button>
  );
}
