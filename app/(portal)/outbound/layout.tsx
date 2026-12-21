import "@/components/portal/suite-mockup.css";

// Scopes every outbound/* page's content in the reference mockups' own
// visual language (suite-mockup.css) instead of the rest of the app's
// design system — see that file's own header comment for why.
export default function OutboundLayout({ children }: { children: React.ReactNode }) {
  return <div className="suite-mock">{children}</div>;
}
