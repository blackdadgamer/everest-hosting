import type {Config} from 'tailwindcss';
export default {content:['./app/**/*.{ts,tsx}','./components/**/*.{ts,tsx}'],theme:{extend:{colors:{ink:'#080B0A',panel:'#101512',line:'#26332B',lime:'#B6F36B',muted:'#8A978E'},boxShadow:{glow:'0 0 42px rgba(182,243,107,.12)'}}},plugins:[]} satisfies Config;
