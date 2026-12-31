// Made-up money for tests. No real amounts.
(function(g){
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const cfg={ver:2,income:60000,tithePct:10,fundsAsOf:'2026-12-01',people:{'r@example.com':'Sam','a@example.com':'Maya'},
env:[{k:'groc',n:'Groceries & soap',cat:'Food / Market',w:'Bank A',ws:'shared',cap:3110},{k:'car',n:'Car & tolls',cat:'Car',w:'Bank A',ws:'shared',cap:940.35},{k:'sam',n:'Sam needs',cat:'Food / One',w:'E-wallet',ws:'sam',cap:1370},{k:'couple',n:'Meals for two',cat:'Food / Two',w:'Bank B',ws:'shared',cap:1690},{k:'dates',n:'Outings',cat:'Outings',w:'Bank B',ws:'shared',cap:820},{k:'treat',n:'Treats & gifts',cat:'Treats',w:'Bank C',ws:'shared',cap:0,note:'Paused for now'},{k:'mneeds',n:'Maya needs',cat:'Maya needs',w:'Maya',ws:'may',cap:1130}],
cats:[['Food / One','Lunches','sam','food','sam'],['Treats','Treats','treat','give','shared'],['Commute','Commute','sam','car','sam'],['Taxi','Taxi','sam','car','sam'],['Food / Market','Groceries','groc','food','shared'],['Soap','Soap & shampoo','groc','food','shared'],['Salary','Salary','','other','sam'],['Car','Car','car','car','shared'],['Food / Two','Meals with Maya','couple','food','shared'],['Outings','Outings','dates','life','shared'],['House / Bills','Bills','','home','shared'],['Trips','Trips','','travel','shared'],['Refund','Refund','','other','shared'],['Gifts','Gifts','treat','give','shared'],['Maya needs','Maya needs','mneeds','food','may'],['Health','Health','','other','sam']].map(a=>({n:a[0],l:a[1],env:a[2],grp:a[3],ws:a[4]})),
inc:['Salary','Refund'],other:['House / Bills','Trips','Gifts','Health'],
plan:[['Giving',6000,'give'],['Needs',30000,'needs'],['Wants',12000,'wants'],['Savings',8000,'save'],['Debt',4000,'debt']],
auto:[['Rent',9400,'mo','shared'],['Power & water',2150,'mo','shared'],['Giving',730,'wk','shared'],['Music & films',610,'mo','sam']],
funds:[['Buffer',7300,40000,'+₱90 a week'],['New laptop',21000,20500,'All there']]};
const rows=[],D=864e5,end=Date.UTC(2026,11,28),names={'Food / Market':['Vegetables','Rice and eggs',''],'Car':['Toll','Gas'],'Food / Two':['Ramen night','Breakfast',''],'Outings':['Museum'],'House / Bills':['Boiler check'],'Food / One':['Lunch',''],'Taxi':['Ride home']};
let n=0;const add=(t,cat,a,o)=>rows.push(Object.assign({id:'m'+n++,d:new Date(t).toISOString().slice(0,10),cat,amount:a,note:(names[cat]||[''])[Math.floor(rnd()*(names[cat]||['']).length)],account:'Cash',cur:'PHP',orig:a,by_email:'',source:'monefy',created_at:'2026-12-18T01:00:00Z'},o||{}));
for(let t=Date.UTC(2019,2,1);t<=end;t+=D){const k=Object.keys(names),m=1+Math.floor(rnd()*2.2);for(let j=0;j<m;j++){const c=k[Math.floor(rnd()*k.length)];add(t,c,-(Math.round((40+rnd()*(c==='House / Bills'?1310:380))*100)/100));}
 const dt=new Date(t).getUTCDate();if(dt===4||dt===19)add(t,'Salary',28400);if(dt===9)add(t,'Refund',860);}
for(let i=0;i<30;i++)add(Date.UTC(2024,6,1+i%9),'Trips',-(290+i),{cur:'NOK',orig:-(870+3*i),account:'Norway',note:'Trip snack'});
for(let w=1;w<30;w++)add(end+w*3*D,'House / Bills',-1180,{note:'Internet bill'});
rows.push({id:'tapp1',d:'2026-12-27',cat:'Food / Two',amount:-365,note:'Sunday lunch',account:'Bank B',cur:'PHP',orig:-365,by_email:'a@example.com',source:'app',created_at:'2026-12-27T05:00:00Z'});
g.__NOW='2026-12-28T04:00:00Z';g.RM_MOCK={email:'r@example.com',config:cfg,entries:rows};
})(window);
