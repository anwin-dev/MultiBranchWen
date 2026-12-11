import '../_styles/lights.css';
import '../_styles/clients.css';

export const metadata = {
  title: '87,000+ clients · RainTech',
  description: '87,000+ clients run their business on RainTech. Watch them light up, one shop at a time.',
  openGraph: { title: '87,000+ clients run their business on RainTech', type: 'website' },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#07061f' };

export default function ClientsLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: "if('scrollRestoration' in history)history.scrollRestoration='manual';window.scrollTo(0,0);" }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
