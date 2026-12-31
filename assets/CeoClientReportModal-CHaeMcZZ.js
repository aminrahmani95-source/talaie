import{i as e}from"./rolldown-runtime-COiEfhsA.js";import{i as t,t as n}from"./vendor-react-TO3cgmuO.js";import{h as r,i,l as a}from"./jalali-DuJfGmYl.js";import{t as o}from"./technicianName-DUTmhJF6.js";import{i as s,r as c}from"./productCounts-Cn_X4wLF.js";import{Dt as l,N as u,Pt as d,W as f,Zt as p,ct as m,i as h,j as g,ut as _,yt as v}from"./vendor-icons-EJ5KjaBr.js";import{$n as y,Ct as b,Dt as x,It as S,Nn as C,_ as w,kt as T,tn as E,w as D}from"./index-4D5Bla9m.js";import{t as O}from"./Portal-LAJJUenz.js";import{r as k}from"./ceoExecutive-BPtAlHH2.js";var A=e(t(),1),j=`کارفرمای گرامی، خلاصه وضعیت و گزارش مراحل انجام‌شده پروژه جهت استحضار تقدیم می‌گردد.`;function M(e){let{project:t,audience:n}=e,l=n===`INTERNAL`,u=k(t),d=D(t).map(e=>({dateJalali:e.dateJalali,installedItem:e.report.installedItem||`عملیات نصب`,workDone:e.report.actionsTaken||`—`,nextActions:e.report.nextActions||``,issues:l?e.report.projectIssues||``:void 0,remainingItems:l?e.report.leftoverItems||``:void 0,statusLabel:w[e.report.reportStatus]||`ثبت‌شده`})),f=e.maxPhotos??4,p=[];if(e.includePhotos!==!1){let e=S(t),n=(e.afterPhotos||[]).filter(Boolean),r=(e.beforePhotos||[]).filter(Boolean);for(let e of n.slice(-Math.min(3,f)))p.push({label:`پس از نصب`,src:e});let i=Math.max(0,f-p.length);if(i>0)for(let e of r.slice(-i))p.push({label:`پیش از نصب`,src:e})}let m=l?(e.tickets||[]).filter(e=>e.projectId===t.id).map(e=>({title:e.blockingReason||e.description||`تیکت ثبت‌شده`,status:e.status===`RESOLVED`?`حل‌شده`:`باز`,priority:e.isBlocking?`مسدودکننده`:`عادی`})):[],h=l?(e.directives||[]).filter(e=>e.projectId===t.id).map(e=>({message:e.message,resolved:!!e.resolvedAt,resolutionNote:e.resolutionNote})):[];return{audience:n,reportTitle:l?`گزارش جامع مدیریتی پروژه (نسخه داخلی)`:`گزارش رسمی وضعیت و پیشرفت پروژه`,issueDateJalali:r(a()),projectCode:t.code||``,customerName:t.customerName||t.title||`کارفرمای گرامی`,customerPhone:t.customerPhone||``,projectTitle:t.title||``,address:t.address||``,scheduledDateJalali:t.scheduledDate?r(i(t.scheduledDate)):`تعیین‌نشده`,teamName:t.assignedTeamName||`اکیپ رسمی گالری طلایی`,productSummary:c(s(t))||``,statusLabel:u.label,satisfactionScore:typeof t.customerSatisfaction==`number`&&t.customerSatisfaction>0?t.customerSatisfaction:null,customNote:(e.customNote??``).trim(),issuerName:o(e.issuerName||`مدیریت عامل`),issuerTitle:(e.issuerTitle||`مدیرعامل گالری طلایی`).trim(),installations:d,photoSources:p,internalTickets:m,internalDirectives:h,internalStuckReason:l&&(E(t).find(e=>e.resolutionStatus!==`RESOLVED`)?.description||E(t)[0]?.description)||``}}async function N(e){let t=String(e||``).trim();if(!t)return null;if(t.startsWith(`data:`)||t.startsWith(`blob:`))return t;try{return await y.getSignedPhotoUrl(t)||(t.startsWith(`http`)?t:null)}catch{return t.startsWith(`http`)?t:null}}async function P(e){if(!e)return null;try{if(e.startsWith(`data:`)||e.startsWith(`blob:`))return{img:await new Promise((t,n)=>{let r=new Image;r.onload=()=>t(r),r.onerror=()=>n(Error(`load failed`)),r.src=e})};let t=await fetch(e);if(!t.ok)return null;let n=await t.blob(),r=URL.createObjectURL(n);try{return{img:await new Promise((e,t)=>{let n=new Image;n.onload=()=>e(n),n.onerror=()=>t(Error(`img load failed`)),n.src=r}),revoke:()=>URL.revokeObjectURL(r)}}catch{return URL.revokeObjectURL(r),null}}catch{return null}}function F(e,t,n){let r=String(t||``).split(/\r?\n/),i=[];for(let t of r){let r=t.trim().split(/\s+/).filter(Boolean);if(r.length===0){i.length>0&&i.push(``);continue}let a=r[0];for(let t=1;t<r.length;t++){let o=`${a} ${r[t]}`;e.measureText(o).width<=n?a=o:(i.push(a),a=r[t])}i.push(a)}return i.length>0?i:[`—`]}async function I(e){let t=M(e);if(typeof document<`u`&&document.fonts?.ready)try{await document.fonts.ready}catch{}let n=`'Vazirmatn', Tahoma, Arial, sans-serif`,r=1080,i=await P(b),a=[];for(let e of t.photoSources){let t=await N(e.src);if(!t)continue;let n=await P(t);n&&a.push({label:e.label,...n})}let o=document.createElement(`canvas`).getContext(`2d`);o.direction=`rtl`;let s=t.customNote?(o.font=`500 22px ${n}`,F(o,t.customNote,920)):[],c=t.installations.map(e=>{o.font=`500 20px ${n}`;let t=F(o,`اقدامات انجام‌شده: ${e.workDone}`,920),r=e.nextActions?F(o,`برنامه بعدی: ${e.nextActions}`,920):[],i=e.issues?F(o,`موانع/ایرادات داخلی: ${e.issues}`,920):[];return{entry:e,workLines:t,nextLines:r,issueLines:i,height:68+t.length*30+(r.length?r.length*28+8:0)+(i.length?i.length*28+8:0)+22}}),l=t.productSummary?226:190,u=s.length>0?44+s.length*34+24:0,d=c.length>0?54+c.reduce((e,t)=>e+t.height+16,0):112,f=a.length>0?Math.ceil(a.length/2):0,p=f>0?54+f*276:0,m=t.audience===`INTERNAL`&&(t.internalTickets.length>0||t.internalDirectives.length>0||t.internalStuckReason)?68+(t.internalStuckReason?52:0)+t.internalTickets.slice(0,4).length*36+t.internalDirectives.slice(0,4).length*36+28:0,h=242+l+(u?20+u:0)+24+d+(p?24+p:0)+(m?24+m:0)+28+148+52,g=document.createElement(`canvas`);g.width=r*2,g.height=Math.ceil(h)*2;let _=g.getContext(`2d`);_.scale(2,2),_.direction=`rtl`;try{_.fillStyle=`#FAF7F0`,_.fillRect(0,0,r,h);let e=_.createLinearGradient(0,0,r,0);e.addColorStop(0,`#A8823B`),e.addColorStop(.5,`#D4B062`),e.addColorStop(1,`#A8823B`),_.fillStyle=e,_.fillRect(0,0,r,10);let o=52;if(_.fillStyle=`#11141B`,_.beginPath(),_.roundRect(52,o,976,166,24),_.fill(),_.strokeStyle=`#C9A45C`,_.lineWidth=2,_.stroke(),i&&_.drawImage(i.img,906,o+34,92,92),_.textAlign=`right`,_.textBaseline=`top`,_.fillStyle=`#E6C882`,_.font=`700 30px ${n}`,_.fillText(`گالری طلایی`,886,o+38),_.fillStyle=`#F3EFE6`,_.font=`600 22px ${n}`,_.fillText(t.reportTitle,886,o+84),_.textAlign=`left`,_.fillStyle=`#C9A45C`,_.font=`700 20px ${n}`,_.fillText(`کد پرونده: ${t.projectCode||`—`}`,80,o+46),_.fillStyle=`#B8B2A6`,_.font=`500 18px ${n}`,_.fillText(`تاریخ صدور: ${t.issueDateJalali}`,80,o+86),o+=190,_.fillStyle=`#FFFFFF`,_.beginPath(),_.roundRect(52,o,976,l,20),_.fill(),_.strokeStyle=`#E5DEC9`,_.lineWidth=1.5,_.stroke(),_.textAlign=`right`,_.fillStyle=`#8A6A24`,_.font=`700 17px ${n}`,_.fillText(`مشخصات کارفرما و پروژه`,1e3,o+22),_.fillStyle=`#18181B`,_.font=`700 26px ${n}`,_.fillText(t.customerName,1e3,o+54),_.fillStyle=`#3F3F46`,_.font=`500 19px ${n}`,_.fillText(`پروژه: ${t.projectTitle}`,1e3,o+96),_.fillText(`تاریخ اجرا: ${t.scheduledDateJalali}  |  اکیپ اجرایی: ${t.teamName}`,1e3,o+130),t.productSummary&&(_.fillStyle=`#52525B`,_.fillText(`اقلام: ${t.productSummary}`,1e3,o+166)),_.textAlign=`left`,_.fillStyle=`#F6EFE0`,_.beginPath(),_.roundRect(76,o+24,270,44,12),_.fill(),_.strokeStyle=`#D4B062`,_.lineWidth=1,_.stroke(),_.fillStyle=`#7A5B1A`,_.font=`700 17px ${n}`,_.textAlign=`center`,_.textBaseline=`middle`,_.fillText(t.statusLabel,211,o+46),_.textBaseline=`top`,o+=l,s.length>0&&(o+=20,_.fillStyle=`#FBF5E6`,_.beginPath(),_.roundRect(52,o,976,u,18),_.fill(),_.strokeStyle=`#DFC487`,_.lineWidth=1.5,_.stroke(),_.textAlign=`right`,_.fillStyle=`#8A6A24`,_.font=`700 17px ${n}`,_.fillText(`پیام ${t.issuerTitle}:`,1e3,o+18),_.fillStyle=`#27272A`,_.font=`500 21px ${n}`,s.forEach((e,t)=>{_.fillText(e,1e3,o+48+t*34)}),o+=u),o+=24,_.textAlign=`right`,_.fillStyle=`#18181B`,_.font=`700 22px ${n}`,_.fillText(`روند اجرا و گزارش‌های نصب`,1028,o),o+=42,c.length===0)_.fillStyle=`#FFFFFF`,_.beginPath(),_.roundRect(52,o,976,70,16),_.fill(),_.strokeStyle=`#E5DEC9`,_.stroke(),_.fillStyle=`#71717A`,_.font=`500 19px ${n}`,_.fillText(`پروژه در وضعیت فعلی ثبت شده و گزارش نصب روزانه هنوز تکمیل نشده است.`,1004,o+22),o+=70;else for(let e of c){_.fillStyle=`#FFFFFF`,_.beginPath(),_.roundRect(52,o,976,e.height,18),_.fill(),_.strokeStyle=`#E5DEC9`,_.lineWidth=1.25,_.stroke(),_.textAlign=`right`,_.fillStyle=`#18181B`,_.font=`700 20px ${n}`,_.fillText(`${e.entry.installedItem}  ·  ${e.entry.dateJalali}`,1002,o+18),_.textAlign=`left`,_.fillStyle=`#8A6A24`,_.font=`700 17px ${n}`,_.fillText(e.entry.statusLabel,78,o+20);let t=o+58;_.textAlign=`right`,_.fillStyle=`#27272A`,_.font=`500 19px ${n}`;for(let n of e.workLines)_.fillText(n,1002,t),t+=30;if(e.nextLines.length>0){t+=6,_.fillStyle=`#52525B`,_.font=`500 18px ${n}`;for(let n of e.nextLines)_.fillText(n,1002,t),t+=28}if(e.issueLines.length>0){t+=6,_.fillStyle=`#B91C1C`,_.font=`500 18px ${n}`;for(let n of e.issueLines)_.fillText(n,1002,t),t+=28}o+=e.height+16}if(a.length>0&&(o+=16,_.textAlign=`right`,_.fillStyle=`#18181B`,_.font=`700 22px ${n}`,_.fillText(`تصاویر مستند پروژه`,1028,o),o+=42,a.forEach((e,t)=>{let r=t%2,i=Math.floor(t/2),a=r===0?550:52,s=o+i*276;_.save(),_.beginPath(),_.roundRect(a,s,478,256,16),_.clip();let c=e.img.naturalWidth||e.img.width||1,l=e.img.naturalHeight||e.img.height||1,u=Math.max(478/c,256/l),d=c*u,f=l*u;_.drawImage(e.img,a+(478-d)/2,s+(256-f)/2,d,f),_.fillStyle=`rgba(17, 20, 27, 0.78)`,_.fillRect(a,s+256-38,478,38),_.fillStyle=`#F3E2B8`,_.font=`700 16px ${n}`,_.textAlign=`right`,_.fillText(e.label,a+478-14,s+256-28),_.restore(),_.strokeStyle=`#DFC487`,_.lineWidth=1.5,_.beginPath(),_.roundRect(a,s,478,256,16),_.stroke()}),o+=f*276),m>0){o+=20,_.fillStyle=`#FFF5F5`,_.beginPath(),_.roundRect(52,o,976,m,18),_.fill(),_.strokeStyle=`#FECACA`,_.lineWidth=1.5,_.stroke();let e=o+20;_.textAlign=`right`,_.fillStyle=`#991B1B`,_.font=`700 19px ${n}`,_.fillText(`جزئیات داخلی (تیکت‌ها، توقف‌ها و دستورات مدیریتی)`,1004,e),e+=38,_.fillStyle=`#27272A`,_.font=`500 18px ${n}`,t.internalStuckReason&&(_.fillText(`علت توقف: ${t.internalStuckReason}`,1004,e),e+=38);for(let n of t.internalTickets.slice(0,4))_.fillText(`• تیکت (${n.status}): ${n.title}`,1004,e),e+=34;for(let n of t.internalDirectives.slice(0,4))_.fillText(`• دستور مدیرعامل (${n.resolved?`انجام شد`:`باز`}): ${n.message}`,1004,e),e+=34;o+=m}return o+=28,_.fillStyle=`#11141B`,_.beginPath(),_.roundRect(52,o,976,148,20),_.fill(),_.strokeStyle=`#C9A45C`,_.lineWidth=1.5,_.stroke(),_.textAlign=`right`,_.fillStyle=`#B8B2A6`,_.font=`500 17px ${n}`,_.fillText(`با احترام و تقدیم بهترین آرزوها`,998,o+28),_.fillStyle=`#E6C882`,_.font=`700 25px ${n}`,_.fillText(t.issuerName,998,o+60),_.fillStyle=`#F3EFE6`,_.font=`500 18px ${n}`,_.fillText(t.issuerTitle,998,o+100),_.textAlign=`left`,_.fillStyle=`#8F897B`,_.font=`500 16px ${n}`,_.fillText(`گالری طلایی · سامانه هوشمند مدیریت پروژه`,82,o+102),await new Promise((e,t)=>{g.toBlob(n=>{n?e(n):t(Error(`تولید تصویر گزارش ناموفق بود.`))},`image/png`)})}finally{i?.revoke?.();for(let e of a)e.revoke?.()}}function L(e){return String(e||``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`)}async function R(e){let t=M(e),n=[];for(let e of t.photoSources){let t=await N(e.src);t&&n.push({label:e.label,url:t})}let r=t.installations.length?t.installations.map(e=>`
      <div class="card">
        <div class="card-head">
          <strong>${L(e.installedItem)} · ${L(e.dateJalali)}</strong>
          <span class="pill">${L(e.statusLabel)}</span>
        </div>
        <p><strong>اقدامات انجام‌شده:</strong> ${L(e.workDone)}</p>
        ${e.nextActions?`<p class="muted"><strong>برنامه بعدی:</strong> ${L(e.nextActions)}</p>`:``}
        ${e.issues?`<p class="danger"><strong>موانع داخلی:</strong> ${L(e.issues)}</p>`:``}
      </div>`).join(``):`<div class="card muted">پروژه در وضعیت فعلی ثبت شده و گزارش نصب روزانه هنوز تکمیل نشده است.</div>`,i=n.length?`<h2>تصاویر مستند پروژه</h2>
       <div class="photos">
         ${n.map(e=>`
           <figure class="photo-card">
             <img src="${L(e.url)}" alt="${L(e.label)}" />
             <figcaption>${L(e.label)}</figcaption>
           </figure>`).join(``)}
       </div>`:``,a=t.audience===`INTERNAL`&&(t.internalStuckReason||t.internalTickets.length>0||t.internalDirectives.length>0)?`<div class="internal-box">
           <h2>جزئیات داخلی مدیریتی (محرمانه · صرفاً داخلی)</h2>
           ${t.internalStuckReason?`<p><strong>علت توقف:</strong> ${L(t.internalStuckReason)}</p>`:``}
           ${t.internalTickets.length>0?`<p><strong>تیکت‌ها:</strong></p><ul>${t.internalTickets.map(e=>`<li>${L(e.title)} (${L(e.status)} · ${L(e.priority)})</li>`).join(``)}</ul>`:``}
           ${t.internalDirectives.length>0?`<p><strong>دستورات مدیرعامل:</strong></p><ul>${t.internalDirectives.map(e=>`<li>${L(e.message)} — <em>${e.resolved?`انجام شد`:`باز`}</em>${e.resolutionNote?` (${L(e.resolutionNote)})`:``}</li>`).join(``)}</ul>`:``}
         </div>`:``,o=`<!DOCTYPE html>
<html dir="rtl" lang="fa">
<head>
  <meta charset="utf-8" />
  <title>${L(t.reportTitle)} - ${L(t.projectCode)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Vazirmatn, Tahoma, Arial, sans-serif;
      color: #18181b;
      background: #fff;
      margin: 0;
      font-size: 12px;
      line-height: 1.7;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2.5px solid #c9a45c;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 52px; height: 52px; object-fit: contain; }
    .brand h1 { margin: 0; font-size: 18px; color: #11141b; }
    .brand p { margin: 2px 0 0; font-size: 11px; color: #7a5b1a; font-weight: 700; }
    .meta { text-align: left; font-size: 11px; color: #52525b; }
    .meta strong { color: #18181b; }
    .summary {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px 18px;
      background: #faf7f0;
      border: 1px solid #e5dec9;
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 14px;
    }
    .summary .label { font-size: 10px; color: #7a5b1a; font-weight: 700; display: block; }
    .summary .val { font-size: 13px; font-weight: 700; color: #18181b; }
    .note {
      background: #fbf5e6;
      border-right: 4px solid #c9a45c;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      font-size: 12px;
    }
    h2 { font-size: 14px; margin: 16px 0 8px; color: #11141b; border-bottom: 1px solid #eee; padding-bottom: 4px; }
    .card {
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .pill {
      background: #f6efe0;
      color: #7a5b1a;
      border: 1px solid #dfc487;
      border-radius: 999px;
      padding: 2px 10px;
      font-size: 10px;
      font-weight: 700;
    }
    .card p { margin: 4px 0; }
    .muted { color: #52525b; }
    .danger { color: #b91c1c; }
    .photos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
    .photo-card {
      margin: 0;
      border: 1px solid #e5dec9;
      border-radius: 10px;
      overflow: hidden;
      page-break-inside: avoid;
    }
    .photo-card img { width: 100%; height: 170px; object-fit: cover; display: block; }
    .photo-card figcaption { padding: 5px 10px; font-size: 10px; background: #faf7f0; color: #52525b; font-weight: 700; }
    .internal-box {
      margin-top: 16px;
      background: #fff5f5;
      border: 1px solid #fecaca;
      border-radius: 10px;
      padding: 12px 16px;
      page-break-inside: avoid;
    }
    .footer {
      margin-top: 24px;
      border-top: 2px solid #c9a45c;
      padding-top: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      page-break-inside: avoid;
    }
    .sig-name { font-size: 15px; font-weight: 700; color: #11141b; }
    .sig-title { font-size: 11px; color: #7a5b1a; font-weight: 700; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <img src="${b}" alt="گالری طلایی" />
      <div>
        <h1>گالری طلایی</h1>
        <p>${L(t.reportTitle)}</p>
      </div>
    </div>
    <div class="meta">
      <div>شماره پرونده: <strong>${L(t.projectCode||`—`)}</strong></div>
      <div>تاریخ صدور: <strong>${L(t.issueDateJalali)}</strong></div>
      <div>وضعیت فعلی: <strong>${L(t.statusLabel)}</strong></div>
    </div>
  </div>

  <div class="summary">
    <div><span class="label">کارفرما</span><span class="val">${L(t.customerName)}</span></div>
    <div><span class="label">عنوان پروژه</span><span class="val">${L(t.projectTitle)}</span></div>
    <div><span class="label">تاریخ اجرا</span><span class="val">${L(t.scheduledDateJalali)}</span></div>
    <div><span class="label">اکیپ اجرایی</span><span class="val">${L(t.teamName)}</span></div>
    ${t.address?`<div style="grid-column:1/-1"><span class="label">نشانی پروژه</span><span>${L(t.address)}</span></div>`:``}
    ${t.productSummary?`<div style="grid-column:1/-1"><span class="label">اقلام پروژه</span><span>${L(t.productSummary)}</span></div>`:``}
  </div>

  ${t.customNote?`<div class="note">${L(t.customNote)}</div>`:``}

  <h2>روند اجرا و گزارش‌های نصب</h2>
  ${r}

  ${i}
  ${a}

  <div class="footer">
    <div>
      <div style="font-size:11px;color:#52525b;">با احترام،</div>
      <div class="sig-name">${L(t.issuerName)}</div>
      <div class="sig-title">${L(t.issuerTitle)}</div>
    </div>
    <div style="font-size:10px;color:#71717a;">گالری طلایی · گزارش رسمی سامانه مدیریت پروژه</div>
  </div>
</body>
</html>`,s=document.createElement(`iframe`);s.style.cssText=`position:fixed;left:0;bottom:0;width:0;height:0;border:0;`,document.body.appendChild(s);let c=s.contentDocument;return!c||!s.contentWindow?(s.remove(),!1):(c.open(),c.write(o),c.close(),setTimeout(()=>{try{s.contentWindow?.focus(),s.contentWindow?.print()}finally{setTimeout(()=>s.remove(),3e3)}},450),!0)}var z=n(),B=({project:e,currentUser:t,tickets:n=[],directives:i=[],onClose:a})=>{x(a);let[s,c]=(0,A.useState)(`CLIENT`),[y,b]=(0,A.useState)(()=>o(t.name||`مدیریت عامل`)),[w,E]=(0,A.useState)(()=>`${C(t)} گالری طلایی`),[D,k]=(0,A.useState)(j),[N,P]=(0,A.useState)(!0),[F,L]=(0,A.useState)(null),B=(0,A.useMemo)(()=>{let t=S(e);return(t.afterPhotos?.length||0)+(t.beforePhotos?.length||0)},[e]),V=(0,A.useMemo)(()=>M({project:e,tickets:n,directives:i,audience:s,issuerName:y,issuerTitle:w,customNote:D,includePhotos:N}),[e,n,i,s,y,w,D,N]),H=typeof navigator<`u`&&typeof navigator.share==`function`,U=()=>`talaei-${(e.code||`project`).replace(/[^a-zA-Z0-9_-]/g,``)}-${s===`CLIENT`?`client-report`:`internal-report`}.png`;return(0,z.jsx)(O,{children:(0,z.jsx)(`div`,{role:`dialog`,"aria-modal":`true`,"aria-label":`خروجی گزارش رسمی مدیرعامل`,className:`fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto`,onClick:e=>{e.target===e.currentTarget&&a()},children:(0,z.jsxs)(`div`,{className:`my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-brand/30 bg-surface shadow-2xl`,children:[(0,z.jsxs)(`div`,{className:`flex items-center justify-between gap-3 border-b border-line bg-sunken px-5 py-4`,children:[(0,z.jsxs)(`div`,{className:`flex items-center gap-3`,children:[(0,z.jsx)(`div`,{className:`flex h-10 w-10 items-center justify-center rounded-2xl border border-brand/30 bg-brand/12 text-brand-ink`,children:(0,z.jsx)(l,{className:`w-5 h-5`})}),(0,z.jsxs)(`div`,{children:[(0,z.jsx)(`h2`,{className:`text-base font-bold text-ink`,children:`خروجی گزارش رسمی به نام شما`}),(0,z.jsxs)(`p`,{className:`text-xs text-ink-3 mt-0.5`,children:[e.customerName||e.title,` · `,(0,z.jsx)(`span`,{className:`font-mono text-brand-ink`,children:e.code})]})]})]}),(0,z.jsx)(`button`,{type:`button`,onClick:a,"aria-label":`بستن`,className:`rounded-xl p-2 text-ink-3 hover:bg-hover hover:text-ink transition cursor-pointer`,children:(0,z.jsx)(h,{className:`w-5 h-5`})})]}),(0,z.jsxs)(`div`,{className:`max-h-[78vh] overflow-y-auto p-5 space-y-5`,children:[(0,z.jsxs)(`div`,{className:`space-y-2`,children:[(0,z.jsx)(`label`,{className:`block text-xs font-bold text-ink-2`,children:`مخاطب گزارش را انتخاب کنید`}),(0,z.jsxs)(`div`,{className:`grid grid-cols-1 sm:grid-cols-2 gap-2.5`,children:[(0,z.jsxs)(`button`,{type:`button`,onClick:()=>c(`CLIENT`),className:`rounded-2xl border p-3.5 text-right transition cursor-pointer ${s===`CLIENT`?`border-brand bg-brand/12 ring-1 ring-brand/40`:`border-line bg-sunken hover:bg-hover/60`}`,children:[(0,z.jsxs)(`div`,{className:`flex items-center justify-between gap-2`,children:[(0,z.jsx)(`span`,{className:`text-sm font-bold text-ink`,children:`نسخه رسمی برای کارفرما`}),(0,z.jsx)(g,{className:`w-4 h-4 ${s===`CLIENT`?`text-brand-ink`:`text-ink-3`}`})]}),(0,z.jsx)(`p`,{className:`text-[11px] text-ink-3 mt-1 leading-relaxed`,children:`تمیز و رسمی · تیکت‌ها، ایرادات و دستورات داخلی نمایش داده نمی‌شوند.`})]}),(0,z.jsxs)(`button`,{type:`button`,onClick:()=>c(`INTERNAL`),className:`rounded-2xl border p-3.5 text-right transition cursor-pointer ${s===`INTERNAL`?`border-brand bg-brand/12 ring-1 ring-brand/40`:`border-line bg-sunken hover:bg-hover/60`}`,children:[(0,z.jsxs)(`div`,{className:`flex items-center justify-between gap-2`,children:[(0,z.jsx)(`span`,{className:`text-sm font-bold text-ink`,children:`نسخه کامل داخلی`}),(0,z.jsx)(m,{className:`w-4 h-4 ${s===`INTERNAL`?`text-brand-ink`:`text-ink-3`}`})]}),(0,z.jsx)(`p`,{className:`text-[11px] text-ink-3 mt-1 leading-relaxed`,children:`شامل تمام جزئیات، تیکت‌ها، توقف‌ها و دستورات مدیریتی برای جلسات داخلی.`})]})]})]}),(0,z.jsxs)(`div`,{className:`grid grid-cols-1 sm:grid-cols-2 gap-3`,children:[(0,z.jsxs)(`div`,{children:[(0,z.jsx)(`label`,{className:`block text-xs font-bold text-ink-2 mb-1.5`,children:`نام امضاکننده در پایین گزارش`}),(0,z.jsx)(`input`,{type:`text`,value:y,onChange:e=>b(e.target.value),className:`w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none`})]}),(0,z.jsxs)(`div`,{children:[(0,z.jsx)(`label`,{className:`block text-xs font-bold text-ink-2 mb-1.5`,children:`عنوان / سمت رسمی`}),(0,z.jsx)(`input`,{type:`text`,value:w,onChange:e=>E(e.target.value),className:`w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none`})]})]}),(0,z.jsxs)(`div`,{children:[(0,z.jsx)(`label`,{className:`block text-xs font-bold text-ink-2 mb-1.5`,children:`پیام کوتاه پیوست (اختیاری)`}),(0,z.jsx)(`textarea`,{rows:2,value:D,onChange:e=>k(e.target.value),placeholder:`مثلاً: کارفرمای گرامی، گزارش پیشرفت پروژه تقدیم حضور می‌گردد.`,className:`w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none resize-none`})]}),(0,z.jsxs)(`label`,{className:`flex items-center justify-between gap-3 rounded-2xl border border-line bg-sunken px-4 py-3 cursor-pointer`,children:[(0,z.jsxs)(`div`,{className:`flex items-center gap-2.5`,children:[(0,z.jsx)(v,{className:`w-4 h-4 text-brand-ink`}),(0,z.jsxs)(`div`,{children:[(0,z.jsx)(`span`,{className:`text-xs sm:text-sm font-bold text-ink block`,children:`نمایش تصاویر پروژه در گزارش`}),(0,z.jsx)(`span`,{className:`text-[11px] text-ink-3`,children:B>0?`${r(B)} تصویر موجود (تا ۴ تصویر برگزیده در خروجی)`:`هنوز تصویری برای این پروژه ثبت نشده است`})]})]}),(0,z.jsx)(`input`,{type:`checkbox`,checked:N&&B>0,disabled:B===0,onChange:e=>P(e.target.checked),className:`h-5 w-5 accent-brand cursor-pointer`})]}),(0,z.jsxs)(`div`,{className:`rounded-2xl border border-brand/25 bg-brand/5 p-3.5 text-xs space-y-1.5`,children:[(0,z.jsxs)(`div`,{className:`flex items-center gap-1.5 font-bold text-brand-ink`,children:[(0,z.jsx)(p,{className:`w-4 h-4`}),(0,z.jsx)(`span`,{children:`محتوای آماده در خروجی:`})]}),(0,z.jsxs)(`p`,{className:`text-ink-2 leading-relaxed`,children:[`سربرگ رسمی گالری طلایی · وضعیت (`,V.statusLabel,`) ·`,` `,r(V.installations.length),` گزارش نصب ·`,` `,N&&B>0?`${r(V.photoSources.length)} تصویر مستند`:`بدون تصویر`,` `,`· امضای «`,V.issuerName,` — `,V.issuerTitle,`».`]})]}),(0,z.jsxs)(`div`,{className:`grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1`,children:[H&&(0,z.jsxs)(`button`,{type:`button`,disabled:F!==null,onClick:async()=>{L(`share`);try{let t=await I({project:e,tickets:n,directives:i,audience:s,issuerName:y,issuerTitle:w,customNote:D,includePhotos:N}),r=new File([t],U(),{type:`image/png`}),a=navigator;if(a.canShare&&a.canShare({files:[r]}))await navigator.share({files:[r],title:`${V.reportTitle} — ${V.customerName}`,text:`${V.reportTitle} (${V.projectCode})`});else{let e=URL.createObjectURL(t),n=document.createElement(`a`);n.href=e,n.download=U(),document.body.appendChild(n),n.click(),n.remove(),setTimeout(()=>URL.revokeObjectURL(e),2500),T(`info`,`مرورگر اشتراک مستقیم فایل را پشتیبانی نکرد؛ تصویر دانلود شد.`)}}catch(e){e?.name!==`AbortError`&&T(`error`,`اشتراک‌گذاری انجام نشد. می‌توانید گزینه دانلود تصویر را بزنید.`)}finally{L(null)}},className:`sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-brand hover:bg-brand-hover text-on-brand px-4 py-3.5 text-sm font-bold transition shadow-md cursor-pointer disabled:opacity-60`,children:[F===`share`?(0,z.jsx)(_,{className:`w-4 h-4 animate-spin`}):(0,z.jsx)(u,{className:`w-4 h-4`}),(0,z.jsx)(`span`,{children:`ارسال مستقیم تصویر در واتساپ / تلگرام`})]}),(0,z.jsxs)(`button`,{type:`button`,disabled:F!==null,onClick:async()=>{L(`download`);try{let t=await I({project:e,tickets:n,directives:i,audience:s,issuerName:y,issuerTitle:w,customNote:D,includePhotos:N}),r=URL.createObjectURL(t),a=document.createElement(`a`);a.href=r,a.download=U(),document.body.appendChild(a),a.click(),a.remove(),setTimeout(()=>URL.revokeObjectURL(r),2500),T(`success`,`تصویر گزارش باکیفیت آماده و دانلود شد.`)}catch{T(`error`,`خطا در تولید تصویر گزارش. لطفاً دوباره تلاش کنید.`)}finally{L(null)}},className:`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60 ${H?`border border-line-strong bg-raised text-ink hover:bg-hover`:`bg-brand hover:bg-brand-hover text-on-brand shadow-md`}`,children:[F===`download`?(0,z.jsx)(_,{className:`w-4 h-4 animate-spin`}):(0,z.jsx)(d,{className:`w-4 h-4`}),(0,z.jsx)(`span`,{children:`دانلود تصویر آماده ارسال (PNG)`})]}),(0,z.jsxs)(`button`,{type:`button`,disabled:F!==null,onClick:async()=>{L(`pdf`);try{await R({project:e,tickets:n,directives:i,audience:s,issuerName:y,issuerTitle:w,customNote:D,includePhotos:N})||T(`error`,`پنجره چاپ باز نشد. لطفاً دوباره امتحان کنید.`)}finally{L(null)}},className:`inline-flex items-center justify-center gap-2 rounded-2xl border border-brand/35 bg-brand/12 text-brand-ink hover:bg-brand/20 px-4 py-3 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60`,children:[F===`pdf`?(0,z.jsx)(_,{className:`w-4 h-4 animate-spin`}):(0,z.jsx)(f,{className:`w-4 h-4`}),(0,z.jsx)(`span`,{children:`چاپ / ذخیره PDF رسمی A4`})]})]})]})]})})})};export{B as CeoClientReportModal};