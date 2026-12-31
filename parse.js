/* Persian amount + category parser */
const NUM={'صفر':0,'یک':1,'یه':1,'دو':2,'سه':3,'چهار':4,'پنج':5,'شش':6,'شیش':6,'هفت':7,'هشت':8,'نه':9,'ده':10,'یازده':11,'دوازده':12,'سیزده':13,'چهارده':14,'پونزده':15,'پانزده':15,'شونزده':16,'شانزده':16,'هفده':17,'هجده':18,'نوزده':19,'بیست':20,'سی':30,'چهل':40,'پنجاه':50,'شصت':60,'هفتاد':70,'هشتاد':80,'نود':90,'صد':100,'دویست':200,'سیصد':300,'چهارصد':400,'پانصد':500,'پونصد':500,'ششصد':600,'هفتصد':700,'هشتصد':800,'نهصد':900};
const MUL={'هزار':1e3,'میلیون':1e6,'ملیون':1e6,'میلیارد':1e9};
const UNIT_T=['تومن','تومان','تومانی','تومنی'];
const CATS=[
 {id:'food',name:'غذا و خوراک',pct:35,kw:['غذا','نهار','ناهار','شام','صبحانه','رستوران','پیتزا','ساندویچ','ساندویج','کباب','نون','نان','سوپرمارکت','سوپر مارکت','میوه','خوراک','خرید خونه','تخم مرغ','برنج','گوشت','مرغ','لبنیات','فست فود','کافه ناهار']},
 {id:'transport',name:'رفت‌وآمد',pct:12,kw:['تاکسی','اسنپ','تپسی','مترو','اتوبوس','بنزین','پارکینگ','کرایه','آژانس','ماشین','بلیط']},
 {id:'phone',name:'شارژ و اینترنت',pct:8,kw:['شارژ','اینترنت','موبایل','بسته','سیمکارت','سیم کارت','ایرانسل','همراه اول','رایتل']},
 {id:'home',name:'خانه و بهداشت',pct:8,kw:['دارو','دکتر','داروخانه','شامپو','صابون','مسواک','خمیر دندان','پوشک','قبض','کرایه خونه','اجاره','شوینده','بهداشتی','درمان']},
 {id:'fun',name:'تفریح و کافه',pct:10,kw:['کافه','قهوه','سینما','بازی','قلیان','تفریح','کافی شاپ','بستنی','نوشابه','چیپس','تنقلات','خوراکی','اسنک','پارک','کتاب','لباس','کفش']},
 {id:'other',name:'متفرقه',pct:12,kw:[]}
];
const SAVE_PCT=15;
const INCOME_TOK=new Set(['واریز','واریزی','واریزش','دریافت','گرفتم','درآمد','حقوق','اومد','اومده','اومدن','آمد','آمده','عیدی','هدیه','یارانه','مستمری','داد','دادن','دادند','دادش','رسید','رسیده','رسیدن','ریخت','ریخته','ریختن','دستم','دستی']);
const SALARY_TOK=new Set(['حقوق','ماهانه','یارانه','مستمری']);
function norm(s){
  return String(s||'')
   .replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632)
   .replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/ۀ/g,'ه').replace(/ً/g,'')
   .replace(/‌/g,' ').replace(/٫/g,'.')
   .replace(/(\d)[,٬،](?=\d)/g,'$1')
   .replace(/(\d)([^\d\s.:])/g,'$1 $2').replace(/([^\d\s.:])(\d)/g,'$1 $2')
   .replace(/\s+/g,' ').trim();
}
function numVal(t){
  if(/^\d+(\.\d+)?$/.test(t))return parseFloat(t);
  return Object.prototype.hasOwnProperty.call(NUM,t)?NUM[t]:null;
}
function groupVal(toks){
  let total=0,cur=0,last=0;
  for(const t of toks){
    if(t==='و')continue;
    if(t==='نیم'){cur+=.5;continue}
    if(MUL[t]){total+=(cur||1)*MUL[t];cur=0;last=MUL[t];continue}
    const v=numVal(t); if(v!==null)cur+=v;
  }
  // محاوره: «دو میلیون و پونصد» یعنی ۲٬۵۰۰٬۰۰۰
  if(last>=1e6&&cur>0&&cur<1000)cur*=cur<1?last:last/1000;
  return Math.round(total+cur);
}
function parseAmount(text){
  const toks=norm(text).split(' ').filter(Boolean);
  const groups=[];let cur=null;
  toks.forEach((tk,i)=>{
    const isNum=numVal(tk)!==null||MUL[tk]||tk==='نیم';
    if(isNum||(tk==='و'&&cur)){
      if(!cur){cur={toks:[],end:i};groups.push(cur)}
      cur.toks.push(tk);cur.end=i;
    }else cur=null;
  });
  let best=null,bv=0;
  for(const g of groups){const v=groupVal(g.toks);if(v>bv){bv=v;best=g}}
  if(!best)return 0;
  const hasMul=best.toks.some(t=>MUL[t]);
  const unitNext=UNIT_T.includes(toks[best.end+1]);
  const rial=toks[best.end+1]==='ریال';
  let amt=bv;
  if(rial)amt=Math.round(amt/10);
  else if(!hasMul&&unitNext&&amt<1000)amt*=1000;
  // Explicit rial amounts may legitimately convert to fewer than 1,000 tomans.
  return rial ? (amt > 0 ? amt : 0) : (amt>=1000?amt:0);
}
function detectCat(text){
  const n=' '+norm(text);
  let best=null,len=0; /* از اول کلمه، و طولانی‌ترین عبارت برنده است */
  for(const c of CATS){for(const k of c.kw){const w=norm(k);if(w.length>len&&n.includes(' '+w)){best=c.id;len=w.length}}}
  return best;
}
function parseEntry(text){
  const toks=norm(text).split(' ');
  const income=toks.some(t=>INCOME_TOK.has(t)&&!(t==='گرفتم'&&detectCat(text)&&!toks.some(x=>x==='حقوق'||x==='پول')));
  const salary=toks.some(t=>SALARY_TOK.has(t));
  return {amt:parseAmount(text),type:income?'in':'out',cat:income?'in':detectCat(text),salary};
}

/* چند ثبت در یک جمله: «۸۰ هزار شام و ۵۰ هزار تاکسی» */
function splitAnd(text){
  const t=text.trim().split(/\s+/);
  const isNum=w=>{const n=norm(w||'');return n.split(' ').every(x=>numVal(x)!==null||MUL[x]||x==='نیم')};
  for(let i=1;i<t.length-1;i++){
    if(t[i]!=='و')continue;
    const a=t.slice(0,i).join(' '),b=t.slice(i+1).join(' ');
    if(isNum(t[i-1])&&isNum(t[i+1])&&!(detectCat(a)&&detectCat(b)))continue; /* «۱ میلیون و ۲۰۰ هزار» یک مبلغه */
    if(parseAmount(a)&&parseAmount(b))return [a,...splitAnd(b)];
  }
  return [text.trim()];
}
function splitEntries(text){
  const hard=String(text).split(/\n|؛|;|،|,(?![0-9۰-۹]{3})|\s+(?:بعدش|همچنین)\s+/).map(x=>x.trim()).filter(Boolean);
  if(!hard.length||!hard.every(x=>parseAmount(x)))return splitAnd(text);
  return hard.flatMap(splitAnd);
}
