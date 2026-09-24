import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:min-h-screen">
      <div className="hidden md:block">
        <SiteHeader />
      </div>
      <main className="flex-1">{children}</main>
      <div className="hidden md:block">
        <SiteFooter />
      </div>
    </div>
  );
}
