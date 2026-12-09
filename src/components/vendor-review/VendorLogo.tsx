import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function VendorLogo({ name, logoUrl, className }: { name: string; logoUrl?: string | null; className?: string }) {
  return (
    <Avatar className={className ?? "h-10 w-10"}>
      {logoUrl ? <AvatarImage src={logoUrl} alt="" /> : null}
      <AvatarFallback aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "?"}</AvatarFallback>
    </Avatar>
  );
}
