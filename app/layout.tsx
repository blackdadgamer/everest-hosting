import type {Metadata} from 'next';import './globals.css';
export const metadata:Metadata={title:{default:'Everest Hosting — Cloud for your bots',template:'%s · Everest Hosting'},description:'Managed Discord bot hosting with transparent hourly and monthly compute.',applicationName:'Everest Hosting',metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'https://hosting.everestai.cloud')};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang='en'><body className='min-h-screen antialiased'>{children}</body></html>}
