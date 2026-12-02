export const categoryGroups = [
  { name: "Reformas e reparos", items: [
    { name: "Eletricista", icon: "ϟ" },
    { name: "Pedreiro", icon: "▧" },
    { name: "Encanador", icon: "♧" },
    { name: "Pintor", icon: "▨" },
    { name: "Marceneiro", icon: "▥" },
    { name: "Montagem de móveis", icon: "▤" },
    { name: "Vidraceiro", icon: "◇" },
    { name: "Serralheiro", icon: "⚒" },
    { name: "Gesseiro e drywall", icon: "▦" },
    { name: "Telhados e calhas", icon: "⌂" },
    { name: "Impermeabilização", icon: "◈" },
    { name: "Pequenos reparos (marido de aluguel)", icon: "⚒" },
    { name: "Instalação de energia solar", icon: "☀" },
  ] },
  { name: "Instalações e assistência técnica", items: [
    { name: "Ar-condicionado", icon: "❄" },
    { name: "Chaveiro", icon: "⚿" },
    { name: "Segurança eletrônica", icon: "◎" },
    { name: "Conserto de eletrodomésticos", icon: "⚙" },
    { name: "Conserto de celular", icon: "▯" },
    { name: "Conserto de computadores", icon: "▣" },
  ] },
  { name: "Limpeza e serviços domésticos", items: [
    { name: "Diarista", icon: "✧" },
    { name: "Desentupidora", icon: "≈" },
    { name: "Dedetização", icon: "⊘" },
    { name: "Jardinagem e paisagismo", icon: "♧" },
    { name: "Limpeza de estofados", icon: "▤" },
    { name: "Limpeza pós-obra", icon: "✦" },
    { name: "Limpeza de piscina", icon: "≈" },
  ] },
  { name: "Automotivo e transporte", items: [
    { name: "Oficina mecânica", icon: "⚙" },
    { name: "Guincho", icon: "↗" },
    { name: "Autoelétrica", icon: "ϟ" },
    { name: "Funilaria e pintura", icon: "▧" },
    { name: "Estética automotiva", icon: "✧" },
    { name: "Fretes e mudanças", icon: "⇄" },
  ] },
  { name: "Eventos e serviços profissionais", items: [
    { name: "Fotografia", icon: "◎" },
    { name: "Buffet e eventos", icon: "☆" },
    { name: "Contabilidade", icon: "▤" },
    { name: "Suporte de TI", icon: "▣" },
    { name: "Criação de sites", icon: "⌘" },
  ] },
];

export const categories = categoryGroups.flatMap((group) => group.items);
const popularNames = ["Ar-condicionado","Eletricista","Pedreiro","Diarista","Chaveiro","Encanador","Segurança eletrônica","Oficina mecânica","Desentupidora","Marceneiro"];
export const popularCategories = popularNames.flatMap((name) => categories.filter((item) => item.name === name));


export const marketplaceStates = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
export const marketplacePlans = [
  { id: "day", days: 1, priceCents: 490 },
  { id: "week", days: 7, priceCents: 2490 },
  { id: "month", days: 30, priceCents: 7990 },
] as const;
export const normalizeMarketplace = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
