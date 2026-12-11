import Image from "next/image";

export function VeryMerchBrand({ compact = false }: { compact?: boolean }) {
  const size = compact ? 24 : 32;
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <Image
        src="/branding/verymerch-mark.png"
        alt=""
        width={size}
        height={size}
        className="shrink-0 object-contain"
      />
      <span>VeryMerch</span>
    </span>
  );
}
