import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "./button";

interface BackButtonProps {
  className?: string;
  fallbackPath?: string;
  children?: React.ReactNode;
}

export default function BackButton({ 
  className = "", 
  fallbackPath = "/",
  children = "Back"
}: BackButtonProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(fallbackPath);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleBack}
      className={`gap-1 text-muted-foreground hover:text-foreground mb-4 ${className}`}
    >
      <ChevronLeft className="w-4 h-4" />
      {children}
    </Button>
  );
}