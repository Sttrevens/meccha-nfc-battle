export const palettes = {
  thermal: {armor:'#ff5a2a',armor2:'#8e251b',panel:'#eee6d9',steel:'#44516e',dark:'#15132d',trim:'#ffb347',glow:'#ff9c2e',glass:'#fae6a3'},
  electric:{armor:'#ffd814',armor2:'#14204a',panel:'#eef4ff',steel:'#44516e',dark:'#10132b',trim:'#19f0ff',glow:'#19f0ff',glass:'#87f6ff'},
  chem:    {armor:'#56655f',armor2:'#2b3a36',panel:'#a9bfb2',steel:'#44516e',dark:'#101a17',trim:'#d19a3f',glow:'#4dff72',glass:'#8cffa0'}
};
// Venom Blade overrides (h3/t3/l3/w3 only; the procedural chem weapons keep `chem`): a touch more teal chroma, calmer panels and a lifted black read cleaner at battle scale.
export const venomTweaks = {armor:'#4f6c61',armor2:'#2a3e38',panel:'#93a89d',dark:'#15231f'};
export const elementFor = id => ({h1:'thermal',h2:'electric',h3:'chem',t1:'thermal',t2:'electric',t3:'chem',l1:'thermal',l2:'electric',l3:'chem',w1:'thermal',w2:'electric',w3:'chem',w4:'electric',w5:'thermal',w6:'chem',w7:'chem',w8:'electric',w9:'thermal'})[id] || 'thermal';
