import '../_styles/main.css';
import '../_styles/lights.css';
import PreIntro from '../../components/PreIntro';

export const metadata = {
  title: 'RainTech Multi-Branch Retail Platform · Every branch. Every counter. One business.',
  description: "One platform for every branch, warehouse, outlet and billing counter. Billing, stock, UPI payments, staff and GST for retail chains, live on the owner's phone.",
  openGraph: {
    title: 'Every branch. Every counter. One business.',
    description: 'Billing, stock, payments, staff and tax for retail chains, live on your phone.',
    type: 'website',
  },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b0930' };

const jsonLd = {"@context":"https://schema.org","@type":"SoftwareApplication","name":"RainTech Multi-Branch Retail Platform","applicationCategory":"BusinessApplication","operatingSystem":"Windows, Android, iOS","publisher":{"@type":"Organization","name":"RainTech Software"},"description":"One platform that runs a whole retail business: every branch, warehouse, outlet and billing counter, with payments, stock, staff, tax and reports joined up in real time."};

export default function RootLayout({ children }) {
  return (
    // the scroll scripts add/remove classes on <html> (pre, lenis, no3d...)
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <PreIntro />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
