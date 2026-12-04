/* 个人新媒体数据看板  —  纯前端，无外部依赖 */
(function(){
'use strict';

var $ = function(s,r){ return (r||document).querySelector(s); };
var $$ = function(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };

var state = {
  platforms: [],
  accounts: [],
  days: [],
  dates: [],
  year: 'all', month: 'all', day: 'all',
  pf: {}, ac: {},
  metric: 'fansTotal',
  view: 'dashboard',
  sortKey: 'publishTime', sortDir: -1,
  rangeTouched: false
};

var PF_NAME = {}, PF_COLOR = {}, ACC = {};

/* ---------- utils ---------- */
function fmt(n){
  if(n===null||n===undefined||n==='') return null;
  n = Number(n);
  if(isNaN(n)) return null;
  if(Math.abs(n)>=100000000) return (n/100000000).toFixed(2).replace(/\.?0+$/,'')+'亿';
  if(Math.abs(n)>=10000) return (n/10000).toFixed(1).replace(/\.0$/,'')+'万';
  return n.toLocaleString('en-US');
}
function num(n){ return (n===null||n===undefined||isNaN(n))?0:Number(n); }
function pad2(n){ return n<10?'0'+n:''+n; }
function ymd(d){ return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate()); }
function parseYmd(s){ var p=s.split('-'); return new Date(+p[0], +p[1]-1, +p[2]); }
function addDays(s,n){ var d=parseYmd(s); d.setDate(d.getDate()+n); return ymd(d); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
function shortDate(d){ var p=d.split('-'); return p[1]+'/'+p[2]; }

var tipEl = null;
/* 精确数值：不缩写，带千分位（tooltip 用） */
function exact(v){
  if(v===null || v===undefined) return '—';
  var n = Math.round(num(v));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function showTip(html,x,y){
  tipEl = tipEl || $('#tip');
  tipEl.innerHTML = html;
  tipEl.classList.add('on');
  var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  var left = x + 14, top = y - h - 10;
  if(left + w > window.innerWidth - 8) left = x - w - 14;
  if(top < 8) top = y + 16;
  tipEl.style.left = left+'px';
  tipEl.style.top = top+'px';
}
function hideTip(){ if(tipEl) tipEl.classList.remove('on'); }

/* ---------- data access ---------- */
function dayObj(date){
  for(var i=0;i<state.days.length;i++) if(state.days[i].date===date) return state.days[i];
  return null;
}
function accOf(day, accId){
  if(!day || !day.accounts) return null;
  for(var i=0;i<day.accounts.length;i++) if(day.accounts[i].accountId===accId) return day.accounts[i];
  return null;
}
function activeAccounts(){
  return state.accounts.filter(function(a){ return state.pf[a.platform] && state.ac[a.id]; });
}
function filteredDates(){
  return state.dates.filter(function(d){
    var p = d.split('-');
    if(state.year!=='all' && p[0]!==state.year) return false;
    if(state.month!=='all' && p[1]!==state.month) return false;
    if(state.day!=='all' && p[2]!==state.day) return false;
    return true;
  });
}
function lastValue(accId, field, dates){
  for(var i=dates.length-1;i>=0;i--){
    var a = accOf(dayObj(dates[i]), accId);
    if(a && a[field]!==null && a[field]!==undefined) return a[field];
  }
  // 粉丝总量是存量快照：所选区间内没有时，回退到全局最近的已知值
  for(var j=state.dates.length-1;j>=0;j--){
    var b = accOf(dayObj(state.dates[j]), accId);
    if(b && b[field]!==null && b[field]!==undefined) return b[field];
  }
  return null;
}

/* 聚合所选账号 + 所选日期 */
function aggregate(dates){
  var accs = activeAccounts();
  var out = {fansEnd:null, fansStart:null, net:0, netKnown:false, posts:0, pd:0, pdKnown:false,
             views:0, likes:0, comments:0, collects:0, shares:0, contents:0, rows:[]};
  var totalEnd = 0, totalStart = 0, anyEnd = false, anyStart = false;

  accs.forEach(function(acc){
    var end = lastValue(acc.id,'fansTotal',dates);
    if(end!==null){ totalEnd += num(end); anyEnd = true; }
    if(dates.length){
      var st = lastValue(acc.id,'fansTotal',[dates[0]]);
      if(st!==null){ totalStart += num(st); anyStart = true; }
    }
  });
  out.fansEnd = anyEnd ? totalEnd : null;
  out.fansStart = anyStart ? totalStart : null;

  dates.forEach(function(dt){
    var day = dayObj(dt);
    if(!day) return;
    var pbp = day.privateDomainByPlatform || {};
    state.platforms.forEach(function(p){
      if(state.pf[p.key] && pbp[p.key]!==null && pbp[p.key]!==undefined){
        out.pd += num(pbp[p.key]); out.pdKnown = true;
      }
    });
    accs.forEach(function(acc){
      var a = accOf(day, acc.id);
      if(!a) return;
      if(a.fansNet!==null && a.fansNet!==undefined){ out.net += num(a.fansNet); out.netKnown = true; }
      out.posts += num(a.postCount);
      (a.contents||[]).forEach(function(c){
        out.views += num(c.views);
        out.likes += num(c.likes);
        out.comments += num(c.comments);
        out.collects += num(c.collects);
        out.shares += num(c.shares);
        out.contents++;
        out.rows.push({
          date: dt, platform: acc.platform, account: acc.name, accountId: acc.id,
          title: c.title, type: c.type, views: c.views, likes: c.likes,
          comments: c.comments, collects: c.collects, shares: c.shares,
          follows: c.follows, url: c.url, publishTime: c.publishTime || dt+' 00:00'
        });
      });
    });
  });
  return out;
}

/* ---------- charts ---------- */
function svg(w,h){
  var s = document.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox','0 0 '+w+' '+h);
  s.setAttribute('preserveAspectRatio','none');
  s.style.width='100%'; s.style.height=h+'px';
  return s;
}
function mk(tag, attrs, parent){
  var e = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(var k in attrs) e.setAttribute(k, attrs[k]);
  if(parent) parent.appendChild(e);
  return e;
}
function niceMax(v){
  if(v<=0) return 10;
  var p = Math.pow(10, Math.floor(Math.log10(v)));
  var n = v/p;
  var m = n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10;
  return m*p;
}

function emptyChart(host, msg){
  host.innerHTML = '<div class="empty"><strong>'+msg+'</strong>该时间范围内还没有数据。采集跑起来后这里会自动出现。</div>';
}

function drawLine(host, dates, series, opt){
  opt = opt || {};
  host.innerHTML='';
  if(!dates.length){ emptyChart(host, '暂无数据'); return; }
  var W=720, H=opt.h||230, P={t:14,r:14,b:28,l:52};
  var n = dates.length;
  var maxV = 0, minV = Infinity;
  series.forEach(function(s){ s.values.forEach(function(v){ if(v!==null && v!==undefined){ if(v>maxV) maxV=v; if(v<minV) minV=v; } }); });
  var lo = 0, hi = niceMax(maxV||1);
  if(opt.zoom && isFinite(minV) && maxV > minV){
    var pad = (maxV - minV) * 0.35 || 1;
    lo = Math.max(0, minV - pad);
    hi = maxV + pad;
  }

  var s = svg(W,H);
  var iw = W-P.l-P.r, ih = H-P.t-P.b;

  for(var g=0; g<=4; g++){
    var y = P.t + ih*g/4;
    mk('line',{x1:P.l,y1:y,x2:W-P.r,y2:y,stroke:'#eef0f3','stroke-width':1},s);
    var t = mk('text',{x:P.l-8,y:y+3.5,'text-anchor':'end','font-size':10,fill:'#8a9099'},s);
    var tv = Math.round(hi - (hi-lo)*g/4);
    t.textContent = (hi - lo) < 2000 ? tv.toLocaleString('en-US') : fmt(tv);
  }

  var labelEvery = n<=8?1:Math.ceil(n/8);
  dates.forEach(function(d,i){
    if(i%labelEvery!==0 && i!==n-1) return;
    var x = P.l + (n===1? iw/2 : iw*i/(n-1));
    var t = mk('text',{x:x,y:H-8,'text-anchor':'middle','font-size':10,fill:'#8a9099'},s);
    t.textContent = shortDate(d);
  });

  series.forEach(function(ser){
    var pts = [], seg = [];
    ser.values.forEach(function(v,i){
      if(v===null||v===undefined){ if(seg.length>1) drawSeg(); seg=[]; return; }
      var x = P.l + (n===1? iw/2 : iw*i/(n-1));
      var y = P.t + ih*(1 - (v-lo)/(hi-lo));
      seg.push([x,y]);
    });
    function drawSeg(){
      var d = seg.map(function(p,i){ return (i?'L':'M')+p[0]+' '+p[1]; }).join(' ');
      mk('path',{d:d,fill:'none',stroke:ser.color,'stroke-width':1.8,'stroke-linejoin':'round','stroke-linecap':'round'},s);
      seg = [];
    }
    if(seg.length) drawSeg();

    ser.values.forEach(function(v,i){
      if(v===null||v===undefined) return;
      if(n>40 && i%3!==0) return;
      var x = P.l + (n===1? iw/2 : iw*i/(n-1));
      var y = P.t + ih*(1 - (v-lo)/(hi-lo));
      var c = mk('circle',{cx:x,cy:y,r:2.6,fill:'#fff',stroke:ser.color,'stroke-width':1.6},s);
      c.style.cursor='pointer';
      c.addEventListener('mouseenter', function(ev){
        showTip('<b>'+esc(shortDate(dates[i]))+'</b>　'+esc(ser.name)+'　'+exact(v), ev.clientX, ev.clientY);
      });
      c.addEventListener('mousemove', function(ev){ showTip('<b>'+esc(shortDate(dates[i]))+'</b>　'+esc(ser.name)+'　'+exact(v), ev.clientX, ev.clientY); });
      c.addEventListener('mouseleave', hideTip);
    });
  });

  host.appendChild(s);
}

function drawBar(host, items, opt){
  opt = opt || {};
  host.innerHTML='';
  if(!items.length){ emptyChart(host,'暂无数据'); return; }
  var W=720, H=opt.h||190, P={t:14,r:14,b:30,l:46};
  var maxV = 0;
  items.forEach(function(it){ if(Math.abs(it.value)>maxV) maxV=Math.abs(it.value); });
  maxV = niceMax(maxV||1);
  var s = svg(W,H), iw=W-P.l-P.r, ih=H-P.t-P.b;
  var bw = Math.min(28, iw/items.length*0.62);

  mk('line',{x1:P.l,y1:P.t+ih,x2:W-P.r,y2:P.t+ih,stroke:'#e8eaee','stroke-width':1},s);
  var t = mk('text',{x:P.l-8,y:P.t+4,'text-anchor':'end','font-size':10,fill:'#8a9099'},s); t.textContent = fmt(maxV);
  var t0 = mk('text',{x:P.l-8,y:P.t+ih+3,'text-anchor':'end','font-size':10,fill:'#8a9099'},s); t0.textContent='0';

  items.forEach(function(it,i){
    var x = P.l + iw*(i+0.5)/items.length;
    var h = ih*Math.abs(it.value)/maxV;
    var y = it.value>=0 ? P.t+ih-h : P.t+ih;
    var color = it.color || '#2f6fb5';
    var r = mk('rect',{x:x-bw/2,y:y,width:bw,height:Math.max(h,1),fill:color,opacity:.86,rx:2},s);
    r.style.cursor='pointer';
    r.addEventListener('mousemove', function(ev){
      showTip('<b>'+esc(it.label)+'</b>　'+exact(it.value)+(it.suffix||''), ev.clientX, ev.clientY);
    });
    r.addEventListener('mouseleave', hideTip);
    if(items.length<=14){
      var tx = mk('text',{x:x,y:H-8,'text-anchor':'middle','font-size':10,fill:'#8a9099'},s);
      tx.textContent = it.short || it.label;
    }
  });
  host.appendChild(s);
}

function drawDonut(host, items){
  host.innerHTML='';
  var total = items.reduce(function(a,b){ return a+Math.max(0,num(b.value)); },0);
  if(!total){ emptyChart(host,'暂无数据'); return; }
  var size=180, r=64, sw=22, cx=size/2, cy=size/2;
  var s = svg(size,size);
  s.style.maxWidth = '210px';
  s.style.margin = '0 auto';
  s.setAttribute('preserveAspectRatio','xMidYMid meet');
  var circ = 2*Math.PI*r, off = 0;
  items.forEach(function(it){
    var frac = Math.max(0,num(it.value))/total;
    var len = circ*frac;
    if(len>0){
      var c = mk('circle',{cx:cx,cy:cy,r:r,fill:'none',stroke:it.color,'stroke-width':sw,
        'stroke-dasharray':len+' '+(circ-len),'stroke-dashoffset':-off,
        transform:'rotate(-90 '+cx+' '+cy+')'},s);
      c.style.cursor='pointer';
      c.addEventListener('mousemove', function(ev){
        showTip('<b>'+esc(it.label)+'</b>　'+fmt(it.value)+'　'+(frac*100).toFixed(1)+'%', ev.clientX, ev.clientY);
      });
      c.addEventListener('mouseleave', hideTip);
      off += len;
    }
  });
  var t1 = mk('text',{x:cx,y:cy-2,'text-anchor':'middle','font-size':19,fill:'#1b1d21','font-weight':700},s);
  t1.textContent = fmt(total);
  var t2 = mk('text',{x:cx,y:cy+15,'text-anchor':'middle','font-size':10.5,fill:'#8a9099'},s);
  t2.textContent = '合计';
  host.appendChild(s);
}

function legend(host, items){
  host.innerHTML = items.map(function(it){
    return '<span><i style="background:'+it.color+'"></i>'+esc(it.label)+'</span>';
  }).join('');
}

/* ---------- render: dashboard ---------- */
/* 取某个月的日期（默认当前月） */
function monthDates(ym){
  if(!ym){
    var now = new Date();
    ym = now.getFullYear() + '-' + ('0'+(now.getMonth()+1)).slice(-2);
  }
  return state.dates.filter(function(d){ return d.indexOf(ym) === 0; });
}

/* 取某个月的目标配置；兼容旧的顶层 targets 写法 */
function goalsFor(ym){
  var g = state.goals;
  if(!g) return null;
  if(g.months && g.months[ym]) return g.months[ym];
  if(g.targets && (!g.month || g.month === ym)){
    return {label: g.label || ym, targets: g.targets, plans: g.plans || {}};
  }
  return null;
}

/* 目标进度区（用户 2026-11-11 要求整块移除，KPI 卡已覆盖这些数）
   容器 #goals 已从 index.html 删掉，本函数保留以便随时恢复：
   把 index.html 里的两个 div 和上面那行调用加回来即可 */
function renderGoals(){
  var host = $('#goals');
  var head = $('#goalsHead');
  if(!host) return;

  var now = new Date();
  var ym = now.getFullYear() + '-' + ('0'+(now.getMonth()+1)).slice(-2);
  var daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  var dayPassed = now.getDate();
  var dayLeft = Math.max(0, daysInMonth - dayPassed);

  var cfg = goalsFor(ym);
  var ds = monthDates(ym);

  // 本月还没配目标：明确提示，而不是静默消失
  if(!cfg || !cfg.targets){
    host.innerHTML = '';
    if(head){
      head.className = 'goals-h';
      head.innerHTML = '<b>目标进度</b><span>本月（' + ym + '）还没设置目标，' +
        '在 <code>data/goals.json</code> 的 months 里加一条即可</span>';
    }
    return;
  }
  if(!ds.length){
    host.innerHTML = '';
    if(head){ head.className = 'goals-h'; head.innerHTML = '<b>目标进度</b><span>' + (cfg.label || ym) + ' · 本月暂无数据</span>'; }
    return;
  }

  var ag = aggregate(ds);
  var posts = ag.posts, net = ag.net || 0, pd = ag.pd || 0, views = ag.views || 0;
  var conv = views ? pd / views : null;
  var t = cfg.targets;

  /* 目标卡展示开关：私域转化率、爆款数量属于「进行中会变的数」
     （月底回看必然不同），暂不放进目标进度，改回 true 即可恢复 */
  var SHOW_GOAL = { conversion: false, hits: false };

  // 本月爆款数：只统计设了爆款标准的平台，口径与内容榜单页一致
  var hitCnt = 0;
  var accOn = {};
  activeAccounts().forEach(function(a){ accOn[a.id] = 1; });
  ds.forEach(function(dt){
    var day = dayObj(dt);
    if(!day) return;
    day.accounts.forEach(function(a){
      if(!accOn[a.accountId]) return;
      (a.contents || []).forEach(function(c){ if(isHit(c, a.platform)) hitCnt++; });
    });
  });

  if(head){
    head.className = 'goals-h';
    head.innerHTML = '<b>' + esc(cfg.label || ym) + ' · 目标进度</b>' +
      '<span>已过 ' + dayPassed + ' / ' + daysInMonth + ' 天 · 剩 ' + dayLeft + ' 天</span>';
  }

  function bar(name, cur, target, fmtFn, extra){
    var ratio = target ? cur / target : 0;
    var shown = Math.min(1, Math.max(0, ratio));
    var cls = ratio >= 1 ? 'done' : (ratio < 0.5 ? 'bad' : (ratio < 0.8 ? 'warn' : ''));
    var need = target - cur;
    var perDay = (dayLeft > 0 && need > 0) ? (need / dayLeft) : 0;
    var meta = extra;
    if(meta === undefined){
      meta = need > 0
        ? ('剩 ' + dayLeft + ' 天，日均需 ' + fmtFn(perDay))
        : ('已超额 +' + fmtFn(-need));
    }
    return '<div class="goal '+cls+'">'+
      '<div class="goal-h"><span>'+name+'</span><b>'+fmtFn(cur)+'<em>/ '+fmtFn(target)+'</em></b></div>'+
      '<div class="goal-bar"><i style="width:'+(shown*100).toFixed(1)+'%"></i></div>'+
      '<div class="goal-meta"><span>'+(ratio*100).toFixed(1)+'%</span><span>'+meta+'</span></div>'+
    '</div>';
  }

  var cards =
    bar('发布量', posts, t.posts, function(v){ return Math.round(v); }) +
    bar('净增关注', net, t.fansNet, function(v){ return Math.round(v); }) +
    bar('新增私域', pd, t.privateDomain, function(v){ return Math.round(v); });

  if(SHOW_GOAL.conversion){
    cards += bar('私域转化率', conv === null ? 0 : conv, t.conversion,
        function(v){ return (v*100).toFixed(2) + '%'; },
        conv === null ? '无曝光数据'
          : (conv >= t.conversion ? '已达标'
             : ('差 ' + ((t.conversion - conv)*100).toFixed(2) + ' 个百分点')));
  }

  if(SHOW_GOAL.hits && t.hits !== undefined && t.hits !== null){
    cards += bar('爆款数量', hitCnt, t.hits,
      function(v){ return Math.round(v); },
      hitCnt >= t.hits ? ('已超额 +' + (hitCnt - t.hits) + ' 条')
                       : ('还差 ' + (t.hits - hitCnt) + ' 条'));
  }

  host.innerHTML = cards;
}

function renderKPI(dates){
  var ag = aggregate(dates);
  var box = $('#kpis');
  var prev = prevRange(dates);
  var prevAg = prev.length ? aggregate(prev) : null;

  function delta(cur, old, invert){
    if(old===null||old===undefined||!prevAg) return '';
    if(old===0) return '';
    var d = (cur-old)/Math.abs(old)*100;
    if(!isFinite(d)||Math.abs(d)<0.05) return '<div class="d">环比持平</div>';
    var cls = d>0 ? (invert?'down':'up') : (invert?'up':'down');
    return '<div class="d">环比 <span class="'+cls+'">'+(d>0?'+':'')+d.toFixed(1)+'%</span></div>';
  }

  var cards = [
    {t:'粉丝总量', v: ag.fansEnd, html: ag.fansEnd===null?'—':fmt(ag.fansEnd), d: (ag.fansStart!==null&&ag.fansEnd!==null)?('<div class="d">区间变化 '+(ag.fansEnd-ag.fansStart>=0?'+':'')+fmt(ag.fansEnd-ag.fansStart)+'</div>'):'', na: ag.fansEnd===null},
    {t:'净增粉丝', v: ag.net, html: ag.netKnown?(ag.net>0?'+':'')+fmt(ag.net):'—', d: delta(ag.net, prevAg&&prevAg.netKnown?prevAg.net:null), na: !ag.netKnown},
    {t:'发布量', v: ag.posts, html: fmt(ag.posts)+'<small>条</small>', d: delta(ag.posts, prevAg?prevAg.posts:null), na:false},
    {t:'新增私域', v: ag.pd, html: ag.pdKnown?fmt(ag.pd)+'<small>人</small>':'—', d: delta(ag.pd, prevAg&&prevAg.pdKnown?prevAg.pd:null), na:!ag.pdKnown},
    {t:'总曝光', v: ag.views, html: fmt(ag.views), d: delta(ag.views, prevAg?prevAg.views:null), na:false},
    {t:'总互动', v: ag.likes+ag.comments+ag.collects+ag.shares, html: fmt(ag.likes+ag.comments+ag.collects+ag.shares), d: delta(ag.likes+ag.comments+ag.collects+ag.shares, prevAg?(prevAg.likes+prevAg.comments+prevAg.collects+prevAg.shares):null), na:false}
  ];

  box.innerHTML = cards.map(function(c){
    return '<div class="kpi'+(c.na?' na':'')+'"><div class="t">'+c.t+'</div>'+
      '<div class="v">'+c.html+'</div>'+c.d+'</div>';
  }).join('');
}

/* 前一等长区间（基于全部日期，非筛选后） */
function prevRange(dates){
  if(!dates.length) return [];
  var n = dates.length;
  var idx = state.dates.indexOf(dates[0]);
  if(idx<=0) return [];
  var start = Math.max(0, idx-n);
  return state.dates.slice(start, idx);
}

function renderTrend(dates){
  var accs = activeAccounts();
  var host = $('#chTrend');
  var metric = state.metric;
  var byPf = {};
  state.platforms.forEach(function(p){ byPf[p.key] = {name:p.name,color:p.color,values:[]}; });

  var lastByAcc = {};
  // 基线：用最近的快照值打底，保证单日/短区间视图也能显示完整平台线
  accs.forEach(function(a){
    var v = lastValue(a.id, 'fansTotal', state.dates);
    if(v!==null && v!==undefined) lastByAcc[a.id] = num(v);
  });
  dates.forEach(function(dt){
    var day = dayObj(dt);
    state.platforms.forEach(function(p){
      // 私域是「天 × 平台」维度，不在账号上，单独处理
      if(metric==='privateDomain'){
        var pbp = day && day.privateDomainByPlatform ? day.privateDomainByPlatform : null;
        var pv = pbp ? pbp[p.key] : null;
        byPf[p.key].values.push((pv===null || pv===undefined) ? null : num(pv));
        return;
      }
      var total = null;
      accs.filter(function(a){ return a.platform===p.key; }).forEach(function(a){
        var row = accOf(day,a.id);
        if(metric==='fansTotal'){
          // 粉丝总量是存量：取最近一次已知值延续，避免曲线断成孤点
          if(row && row.fansTotal!==null && row.fansTotal!==undefined) lastByAcc[a.id] = num(row.fansTotal);
          var lv = lastByAcc[a.id];
          if(lv!==undefined) total = (total===null?0:total) + lv;
        } else {
          if(!row) return;
          var v;
          if(metric==='views'){
            var sv = 0, hv = false;
            (row.contents||[]).forEach(function(c){ sv += num(c.views); hv = true; });
            v = hv ? sv : 0;
          } else {
            v = (metric==='fansNet') ? row[metric] : num(row[metric]);
          }
          if(v!==null && v!==undefined){ total = (total===null?0:total) + num(v); }
        }
      });
      byPf[p.key].values.push(total);
    });
  });

  var series = state.platforms.filter(function(p){
    return byPf[p.key].values.some(function(v){ return v!==null; });
  }).map(function(p){ return byPf[p.key]; });

  if(!series.length){ emptyChart(host,'暂无数据'); $('#lgTrend').innerHTML=''; return; }

  var TITLES_TREND = {
    fansTotal: ['粉丝总量趋势','各平台每日累计粉丝'],
    fansNet: ['每日净增粉丝','按平台拆分，含掉粉'],
    postCount: ['每日发布量','各平台当日发布条数'],
    privateDomain: ['私域量趋势','各平台每日新增私域 · 仅本人'],
    views: ['每日曝光','各平台内容曝光合计']
  };
  var tt = TITLES_TREND[metric] || TITLES_TREND.fansTotal;
  var te = $('#trendTitle'), ts = $('#trendSub');
  if(te) te.textContent = tt[0];
  if(ts) ts.textContent = tt[1];

  var unit = metric==='fansTotal'?'累计':metric==='fansNet'?'净增':metric==='postCount'?'条':'人';
  drawLine(host, dates, series, {h: 235});
  legend($('#lgTrend'), series.map(function(s){ return {label:s.name, color:s.color}; }));
}

/* 占比卡统一模版：环图 + 列表（名称/数值/百分比/横条）+ 合计行
   desc 为合计行左侧文字 */
function shareRows(items, denom, totalValue, totalLabel){
  var total = denom;
  var sumShown = (totalValue === undefined || totalValue === null) ? denom : totalValue;
  var rows = items.map(function(it){
    var pct = total ? it.value/total*100 : 0;
    return '<div class="pd-row">'+
      '<i style="background:'+it.color+'"></i>'+
      '<span class="pd-name">'+esc(it.label)+'</span>'+
      '<span class="pd-val">'+fmt(it.value)+'</span>'+
      '<span class="pd-pct">'+pct.toFixed(1)+'%</span>'+
      '<span class="pd-bar"><b style="width:'+pct.toFixed(1)+'%;background:'+it.color+'"></b></span>'+
    '</div>';
  });
  rows.push('<div class="pd-row pd-total">'+
    '<i style="background:transparent"></i>'+
    '<span class="pd-name">'+(totalLabel || '合计')+'</span>'+
    '<span class="pd-val">'+fmt(sumShown)+'</span>'+
    '<span class="pd-pct">100%</span>'+
    '<span class="pd-bar"></span>'+
  '</div>');
  return rows.join('');
}

function renderShare(dates){
  var host = $('#chShare'), list = $('#shareList');
  var accs = activeAccounts();
  var items = state.platforms.map(function(p){
    var total = 0, has = false;
    accs.filter(function(a){ return a.platform===p.key; }).forEach(function(a){
      var v = lastValue(a.id,'fansTotal',dates);
      if(v!==null){ total += num(v); has = true; }
    });
    return {label:p.name, color:p.color, value: has?total:0};
  }).filter(function(it){ return it.value>0; });

  if(!items.length){
    if(host) host.innerHTML = '<div class="empty" style="border:none"><strong>暂无粉丝数据</strong></div>';
    if(list) list.innerHTML = '';
    return;
  }
  var sum = 0;
  items.forEach(function(it){ sum += it.value; });
  drawDonut(host, items);
  if(list) list.innerHTML = shareRows(items, sum, sum, '合计');
}

function renderPdShare(dates){
  var host = $('#chPdShare'), list = $('#pdShareList');
  if(!host || !list) return;
  var by = {}, total = 0;
  dates.forEach(function(dt){
    var day = dayObj(dt);
    if(!day || !day.privateDomainByPlatform) return;
    state.platforms.forEach(function(p){
      if(!state.pf[p.key]) return;
      var v = day.privateDomainByPlatform[p.key];
      if(v===null || v===undefined) return;
      by[p.key] = (by[p.key]||0) + num(v);
      total += num(v);
    });
  });
  var items = state.platforms.filter(function(p){ return (by[p.key]||0) > 0; })
    .map(function(p){ return {label:p.name, color:p.color, value:by[p.key]}; })
    .sort(function(a,b){ return b.value-a.value; });

  if(!items.length){
    host.innerHTML = '<div class="empty" style="border:none"><strong>暂无私域数据</strong></div>';
    list.innerHTML = '';
    return;
  }
  drawDonut(host, items);
  list.innerHTML = shareRows(items, total, total, '合计');
}

function renderNet(dates){
  var accs = activeAccounts();
  var host = $('#chNet');
  var items = dates.map(function(dt){
    var day = dayObj(dt), total = 0, has=false;
    accs.forEach(function(a){
      var row = accOf(day,a.id);
      if(row && row.fansNet!==null && row.fansNet!==undefined){ total += num(row.fansNet); has=true; }
    });
    return {label:dt, short:shortDate(dt), value: has?total:0, color: total>=0?'#b3202a':'#2f6fb5'};
  });
  if(!items.length){ emptyChart(host,'暂无数据'); return; }
  drawBar(host, items, {h:190});
}

function renderFanShare(dates){
  var host = $('#chFanShare'), list = $('#fanShareList');
  if(!host || !list) return;
  var accs = activeAccounts();
  var by = {};
  dates.forEach(function(dt){
    var day = dayObj(dt); if(!day) return;
    accs.forEach(function(a){
      var r = accOf(day, a.id); if(!r) return;
      if(r.fansNet===null || r.fansNet===undefined) return;
      by[a.platform] = (by[a.platform]||0) + num(r.fansNet);
    });
  });
  var pos = state.platforms.filter(function(p){ return state.pf[p.key] && (by[p.key]||0) > 0; })
    .map(function(p){ return {label:p.name, color:p.color, value:by[p.key]}; })
    .sort(function(a,b){ return b.value-a.value; });
  var neg = state.platforms.filter(function(p){ return state.pf[p.key] && (by[p.key]||0) < 0; })
    .map(function(p){ return {label:p.name, color:p.color, value:by[p.key]}; });
  var posTotal = 0, allTotal = 0;
  pos.forEach(function(x){ posTotal += x.value; });
  pos.concat(neg).forEach(function(x){ allTotal += x.value; });

  if(!pos.length && !neg.length){
    host.innerHTML = '<div class="empty" style="border:none"><strong>区间内没有净增数据</strong></div>';
    list.innerHTML = '';
    return;
  }
  if(!pos.length){
    host.innerHTML = '<div class="empty" style="border:none"><strong>各平台均为负增长</strong></div>';
  } else {
    drawDonut(host, pos);
  }
  var html = shareRows(pos, posTotal, allTotal, '合计');
  if(neg.length){
    var negHtml = neg.map(function(it){
      return '<div class="pd-row">'+
        '<i style="background:'+it.color+'"></i>'+
        '<span class="pd-name">'+esc(it.label)+'</span>'+
        '<span class="pd-val" style="color:#2f6fb5">'+fmt(it.value)+'</span>'+
        '<span class="pd-pct">负增长</span>'+
        '<span class="pd-bar"></span>'+
      '</div>';
    }).join('');
    html = html.replace('<div class="pd-row pd-total">', negHtml + '<div class="pd-row pd-total">');
  }
  list.innerHTML = html;
}

function renderPd(dates){
  var accs = activeAccounts();
  var host = $('#chPd');
  var any = false;
  var items = dates.map(function(dt){
    var day = dayObj(dt), total = 0, has=false;
    var pbp = day && day.privateDomainByPlatform ? day.privateDomainByPlatform : {};
    state.platforms.forEach(function(p){
      if(state.pf[p.key] && pbp[p.key]!==null && pbp[p.key]!==undefined){ total += num(pbp[p.key]); has=true; any=true; }
    });
    return {label:dt, short:shortDate(dt), value: has?total:0, color:'#2f6fb5'};
  });
  if(!any){
    host.innerHTML = '<div class="empty"><strong>私域量尚未接入</strong>小裂变 SCRM 的每日新增客户数还没并进来，接入后这里按平台显示每日增量。</div>';
    return;
  }
  drawBar(host, items, {h:190});
}

/* ---------- render: accounts ---------- */
function accSeries(a, dates, metric){
  var out = [];
  var base = null;
  if(metric==='fansTotal'){
    var gv = lastValue(a.id, 'fansTotal', state.dates);
    base = (gv===null||gv===undefined) ? null : num(gv);
  }
  dates.forEach(function(dt){
    var row = accOf(dayObj(dt), a.id);
    if(metric==='fansTotal'){
      if(row && row.fansTotal!==null && row.fansTotal!==undefined) base = num(row.fansTotal);
      out.push(base);
    } else if(metric==='fansNet'){
      out.push(row && row.fansNet!==null && row.fansNet!==undefined ? num(row.fansNet) : null);
    } else if(metric==='postCount'){
      out.push(row ? num(row.postCount) : 0);
    } else if(metric==='privateDomain'){
      var pv = (dayObj(dt) && dayObj(dt).privateDomainByPlatform) ? dayObj(dt).privateDomainByPlatform[a.platform] : null;
      out.push((pv===null||pv===undefined) ? null : num(pv));
    } else {
      var v = 0, has = false;
      if(row) (row.contents||[]).forEach(function(c){ v += num(c.views); has = true; });
      out.push(has ? v : 0);
    }
  });
  return out;
}

function renderAccounts(dates){
  var box = $('#accGrid');
  var accs = activeAccounts();
  if(!accs.length){ box.className='acc-grid'; box.innerHTML='<div class="empty"><strong>没有选中的账号</strong>在上方账号筛选里选中要看账号。</div>'; return; }

  box.className = 'acc-detail';
  var pdByPf = {};
  dates.forEach(function(dt){
    var day = dayObj(dt);
    if(!day || !day.privateDomainByPlatform) return;
    Object.keys(day.privateDomainByPlatform).forEach(function(k){
      pdByPf[k] = (pdByPf[k]||0) + num(day.privateDomainByPlatform[k]);
    });
  });

  box.innerHTML = accs.map(function(a){
    var m = (state.accMetric && state.accMetric[a.id]) || 'fansTotal';
    var end = lastValue(a.id,'fansTotal',dates);
    var net=0, posts=0, views=0, hasNet=false;
    dates.forEach(function(dt){
      var row = accOf(dayObj(dt), a.id);
      if(!row) return;
      if(row.fansNet!==null && row.fansNet!==undefined){ net+=num(row.fansNet); hasNet=true; }
      posts += num(row.postCount);
      (row.contents||[]).forEach(function(c){ views += num(c.views); });
    });
    var sw = [['fansTotal','粉丝总量'],['fansNet','净增'],['postCount','发布量'],['views','曝光'],['privateDomain','私域']].map(function(x){
      return '<button data-acc="'+a.id+'" data-m="'+x[0]+'"'+(m===x[0]?' class="on"':'')+'>'+x[1]+'</button>';
    }).join('');
    var hitCnt = 0;
    dates.forEach(function(dt){
      var row = accOf(dayObj(dt), a.id);
      if(!row) return;
      (row.contents||[]).forEach(function(c){ if(isHit(c, a.platform)) hitCnt++; });
    });
    var pdv = pdByPf[a.platform];
    var samePf = accs.filter(function(x){ return x.platform===a.platform; }).length;
    return '<div class="panel acc-panel">'+
      '<div class="panel-h">'+
        '<h2><span class="pf-dot" style="background:'+PF_COLOR[a.platform]+'"></span>'+esc(a.name)+'</h2>'+
        '<span class="sub">'+esc(PF_NAME[a.platform]||'')+'</span>'+
        '<div class="sw">'+sw+'</div>'+
      '</div>'+
      '<div class="acc-kpis">'+
        '<span>粉丝总量 <b>'+(end===null?'—':fmt(end))+'</b></span>'+
        '<span>区间净增 <b style="color:'+(hasNet?(net>=0?'#b3202a':'#2f6fb5'):'#515863')+'">'+(hasNet?(net>0?'+':'')+fmt(net):'—')+'</b></span>'+
        '<span>发布量 <b>'+fmt(posts)+'</b></span>'+
        '<span>总曝光 <b>'+fmt(views)+'</b></span>'+
        '<span title="'+(hitRule(a.platform)?('爆款标准：'+hitRule(a.platform).label):'该平台未设爆款标准，不算爆款')+'">爆款 <b'+(hitCnt?' style="color:#b3202a"':'')+'>'+(hitRule(a.platform)?hitCnt:'—')+'</b>'+(hitRule(a.platform)?' 条':'')+'</span>'+
        '<span>私域量 <b>'+(pdv===undefined?'—':fmt(pdv))+'</b>'+(samePf>1?'<em>同平台合计</em>':'')+'</span>'+
      '</div>'+
      '<div class="chart" id="acc-ch-'+a.id+'"></div>'+
    '</div>';
  }).join('');

  accs.forEach(function(a){
    var m = (state.accMetric && state.accMetric[a.id]) || 'fansTotal';
    var host = $('#acc-ch-'+a.id);
    if(!host) return;
    var vals = accSeries(a, dates, m);
    var known = vals.filter(function(v){ return v!==null; }).length;
    if(dates.length < 2){
      host.innerHTML = '<div class="empty"><strong>趋势需要至少两天</strong>把区间切到「近7天 / 近30天 / 自定义」。</div>';
    } else if(!known){
      host.innerHTML = '<div class="empty"><strong>这个账号在该区间没有数据</strong></div>';
    } else {
      drawLine(host, dates, [{name:a.name, color:PF_COLOR[a.platform], values:vals}], {h:210, zoom: m==='fansTotal'});
    }
  });

  $$('#accGrid .sw button').forEach(function(b){
    b.onclick = function(){
      var id = b.getAttribute('data-acc'), m = b.getAttribute('data-m');
      state.accMetric = state.accMetric || {};
      state.accMetric[id] = m;
      renderAccounts(currentDates());
    };
  });
}

/* ---------- render: content table ---------- */
var CT_COLS = [
  {k:'publishTime', t:'发布时间', w:''},
  {k:'platform', t:'平台'},
  {k:'account', t:'账号'},
  {k:'title', t:'标题'},
  {k:'views', t:'曝光', num:true},
  {k:'comments', t:'评论', num:true},
  {k:'likes', t:'点赞', num:true},
  {k:'collects', t:'收藏', num:true},
  {k:'shares', t:'分享', num:true},
  {k:'follows', t:'涨粉', num:true},
  {k:'eng', t:'互动率', num:true}
];

function renderContent(dates){
  var ag = aggregate(dates);
  var rows = ag.rows.slice();
  var k = state.sortKey, dir = state.sortDir;

  rows.sort(function(a,b){
    var av = a[k], bv = b[k];
    if(k==='eng'){
      av = engagement(a); bv = engagement(b);
      av = av===null?-1:av; bv = bv===null?-1:bv;
    }
    if(k==='platform'){ av = PF_NAME[a.platform]||''; bv = PF_NAME[b.platform]||''; }
    if(typeof av==='string' || typeof bv==='string'){
      return String(av||'').localeCompare(String(bv||''),'zh') * dir;
    }
    return (num(av)-num(bv)) * dir;
  });

  $('#ctSub').textContent = ag.rows.length ? ('共 '+ag.rows.length+' 条内容') : '';

  var tbl = $('#ctTbl');
  if(!rows.length){
    tbl.innerHTML = '<tbody><tr><td colspan="11" style="padding:0"><div class="empty" style="border:none;background:none"><strong>暂无内容数据</strong>所选区间内没有采集到发布内容。</div></td></tr></tbody>';
    return;
  }

  var head = '<thead><tr>' + CT_COLS.map(function(c){
    var sorted = state.sortKey===c.k;
    return '<th class="'+(c.num?'num ':'')+(sorted?'sorted':'')+'" data-k="'+c.k+'">'+c.t+
      '<span class="ar">'+(sorted?(state.sortDir>0?'▲':'▼'):'◆')+'</span></th>';
  }).join('') + '</tr></thead>';

  window.__ctRows = rows;
  var body = rows.map(function(r, ri){
    var e = engagement(r);
    return '<tr>'+
      '<td>'+esc((r.publishTime||'').slice(0,16))+'</td>'+
      '<td><span class="pf-tag"><i style="background:'+PF_COLOR[r.platform]+'"></i>'+esc(PF_NAME[r.platform]||r.platform)+'</span></td>'+
      '<td>'+esc(r.account)+'</td>'+
      '<td class="title">'+(r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener">'+esc(r.title||'(无标题)')+'</a>':esc(r.title||'(无标题)'))+
        (isHit(r, r.platform) ? '<span class="hit-badge" title="'+esc(hitText(r, r.platform))+'">爆款</span>' : '')+'</td>'+
      '<td class="num">'+cell(r.views)+'</td>'+
      '<td class="num">'+cell(r.comments)+'</td>'+
      '<td class="num">'+cell(r.likes)+'</td>'+
      '<td class="num">'+cell(r.collects)+'</td>'+
      '<td class="num">'+cell(r.shares)+'</td>'+
      '<td class="num">'+cell(r.follows)+'</td>'+
      '<td class="num">'+(e===null?'<span class="dash">—</span>':(e*100).toFixed(2)+'%')+'</td>'+
    '</tr>';
  }).join('');

  tbl.innerHTML = head + '<tbody>' + body + '</tbody>';

  $$('#ctTbl th').forEach(function(th){
    th.addEventListener('click', function(){
      var key = th.getAttribute('data-k');
      if(state.sortKey===key) state.sortDir *= -1;
      else { state.sortKey = key; state.sortDir = (key==='views'||key==='likes'||key==='comments'||key==='collects'||key==='shares'||key==='follows'||key==='eng') ? -1 : -1; }
      renderContent(filteredDates());
    });
  });
}
function cell(v){ return (v===null||v===undefined)?'<span class="dash">—</span>':fmt(v); }

/* 爆款判定：阈值读 data/goals.json 的 hitRules，不再硬编码 */
function hitRule(pf){
  var r = state.goals && state.goals.hitRules;
  return (r && r[pf]) ? r[pf] : null;
}

function hitValue(c, rule){
  if(rule.field === 'likesCollects') return num(c.likes) + num(c.collects);
  return num(c[rule.field]);
}

function isHit(c, pf){
  var rule = hitRule(pf);
  if(!c || !rule) return false;
  return hitValue(c, rule) >= num(rule.min);
}

/* 爆款状态：yes 是 / no 否 / na 该平台没设标准 */
function hitState(c, pf){
  if(!hitRule(pf)) return 'na';
  return isHit(c, pf) ? 'yes' : 'no';
}

function hitText(c, pf){
  var rule = hitRule(pf);
  if(!rule) return '该平台未设爆款标准';
  return rule.label + '（实际 ' + fmt(hitValue(c, rule)) + '）';
}

function engagement(r){
  var v = num(r.views);
  if(!v) return null;
  // 三个互动字段都没有（如公众号历史文章后台不给点赞/评论/收藏）算不出互动率，返回 null 显示「—」
  if(r.likes===null && r.comments===null && r.collects===null) return null;
  var inter = num(r.likes)+num(r.comments)+num(r.collects);
  // 互动数大于曝光＝数据口径有问题（历史上知乎把赞同数当阅读量就这么算出了 1266%），一律显示「—」
  if(inter > v) return null;
  return inter/v;
}

/* ---------- render: compare ---------- */
function renderCompare(dates){
  var tbl = $('#cmpTbl');
  var accs = activeAccounts();
  var rows = state.platforms.map(function(p){
    var sub = accs.filter(function(a){ return a.platform===p.key; });
    var fans=0, hasFans=false, net=0, hasNet=false, posts=0, pd=0, views=0, likes=0, com=0, col=0, sha=0;
    sub.forEach(function(a){
      var e = lastValue(a.id,'fansTotal',dates);
      if(e!==null){ fans+=num(e); hasFans=true; }
    });
    dates.forEach(function(dt){
      var day = dayObj(dt);
      if(day && day.privateDomainByPlatform && day.privateDomainByPlatform[p.key]!==null && day.privateDomainByPlatform[p.key]!==undefined){
        pd += num(day.privateDomainByPlatform[p.key]);
      }
      sub.forEach(function(a){
        var r = accOf(day,a.id); if(!r) return;
        if(r.fansNet!==null && r.fansNet!==undefined){ net+=num(r.fansNet); hasNet=true; }
        posts += num(r.postCount);
        (r.contents||[]).forEach(function(c){
          views+=num(c.views); likes+=num(c.likes); com+=num(c.comments); col+=num(c.collects); sha+=num(c.shares);
        });
      });
    });
    var eng = views? (likes+com+col)/views : null;
    return {p:p, accounts:sub.length, fans:hasFans?fans:null, net:hasNet?net:null, posts:posts, pd:pd, views:views, inter:likes+com+col+sha, eng:eng};
  });

  if(!rows.length || !rows.some(function(r){ return r.accounts; })){
    tbl.innerHTML = '<tbody><tr><td><div class="empty" style="border:none;background:none"><strong>暂无数据</strong>先在上方选择平台与账号。</div></td></tr></tbody>';
    return;
  }

  var head = '<thead><tr><th>平台</th><th class="num">账号数</th><th class="num">粉丝总量</th><th class="num">净增</th><th class="num">发布量</th><th class="num" title="私域工具导出，仅本人">新增私域</th><th class="num">总曝光</th><th class="num" title="点赞 + 评论 + 收藏 + 分享">总互动</th><th class="num" title="（点赞 + 评论 + 收藏）÷ 曝光，不含分享">互动率</th></tr></thead>';
  var body = rows.filter(function(r){ return r.accounts>0; }).map(function(r){
    return '<tr>'+
      '<td><span class="pf-tag"><i style="background:'+r.p.color+'"></i>'+esc(r.p.name)+'</span></td>'+
      '<td class="num">'+r.accounts+'</td>'+
      '<td class="num">'+(r.fans===null?'<span class="dash">—</span>':fmt(r.fans))+'</td>'+
      '<td class="num" style="color:'+(r.net===null?'#515863':(r.net>=0?'#b3202a':'#2f6fb5'))+'">'+(r.net===null?'<span class="dash">—</span>':(r.net>0?'+':'')+fmt(r.net))+'</td>'+
      '<td class="num">'+fmt(r.posts)+'</td>'+
      '<td class="num">'+fmt(r.pd)+'</td>'+
      '<td class="num">'+fmt(r.views)+'</td>'+
      '<td class="num">'+fmt(r.inter)+'</td>'+
      '<td class="num">'+(r.eng===null?'<span class="dash">—</span>':(r.eng*100).toFixed(2)+'%')+'</td>'+
    '</tr>';
  }).join('');
  tbl.innerHTML = head + '<tbody>'+body+'</tbody>';
}

/* 平台对比 · 每日趋势折线 */
function renderCompareTrend(dates){
  var host = $('#chCmpTrend');
  var metric = state.cmpMetric || 'views';
  var accs = activeAccounts();

  var series = state.platforms.map(function(p){
    var sub = accs.filter(function(a){ return a.platform===p.key; });
    var vals = dates.map(function(dt){
      var day = dayObj(dt);
      if(!day) return null;
      if(metric==='privateDomain'){
        var v = day.privateDomainByPlatform ? day.privateDomainByPlatform[p.key] : null;
        return (v===null||v===undefined) ? null : num(v);
      }
      if(metric==='postCount'){
        var n = 0, any = false;
        sub.forEach(function(a){
          var r = accOf(day, a.id);
          if(r){ n += num(r.postCount); any = true; }
        });
        return any ? n : null;
      }
      if(metric==='fansNet'){
        var s = 0, has = false;
        sub.forEach(function(a){
          var r = accOf(day, a.id);
          if(r && r.fansNet!==null && r.fansNet!==undefined){ s += num(r.fansNet); has = true; }
        });
        return has ? s : null;
      }
      var v2 = 0, has2 = false;
      sub.forEach(function(a){
        var r = accOf(day, a.id);
        if(!r) return;
        (r.contents||[]).forEach(function(c){ v2 += num(c.views); has2 = true; });
      });
      return has2 ? v2 : null;
    });
    return {name:p.name, color:p.color, values:vals};
  }).filter(function(s){ return s.values.some(function(v){ return v!==null; }); });

  if(!series.length || dates.length<2){
    host.innerHTML = '<div class="empty"><strong>趋势需要至少两天数据</strong>把上方区间放到「近7天 / 近30天 / 自定义」就能看到逐日走势。</div>';
    $('#lgCmpTrend').innerHTML = '';
    return;
  }
  drawLine(host, dates, series, {h:245});
  legend($('#lgCmpTrend'), series.map(function(s){ return {label:s.name, color:s.color}; }));
}

/* ---------- render: ranking ---------- */
function renderTopics(dates){
  var host = $('#topicTable');
  if(!host) return;
  var t = state.topics;
  if(!t || !t.items || !t.items.length){
    host.innerHTML = '<div class="empty" style="border:none">还没有主题标签，运行 python scripts/build_topics.py 生成</div>';
    return;
  }
  var set = {};
  dates.forEach(function(d){ set[d] = 1; });
  // 跟随顶部的平台 / 账号筛选（与其它视图口径一致）
  var accOn = {};
  activeAccounts().forEach(function(a){ accOn[a.id] = 1; });
  var rows = t.items.filter(function(x){ return set[x.date] && accOn[x.acc]; });
  if(!rows.length){
    host.innerHTML = '<div class="empty" style="border:none">当前筛选条件下没有带标签的内容</div>';
    return;
  }
  var by = {};
  rows.forEach(function(x){
    var k = x.topic || '其他';
    if(!by[k]) by[k] = {topic:k, n:0, views:0, hit:0, viewsN:0};
    by[k].n++;
    var v = x.views;
    if(v !== null && v !== undefined){ by[k].views += num(v); by[k].viewsN++; }
    var h = false;
    h = isHit(x, x.platform);
    if(h) by[k].hit++;
  });
  var list = Object.keys(by).map(function(k){ return by[k]; })
    .sort(function(a,b){ return b.views - a.views; });

  var allViews = 0;
  list.forEach(function(x){ allViews += x.views; });
  var totalN = rows.length, totalHit = 0;
  list.forEach(function(x){ totalHit += x.hit; });

  var head = '<tr><th>主题</th><th class="num">篇数</th><th class="num">总曝光</th>'+
    '<th class="num">平均曝光</th><th class="num">爆款数</th><th class="num">爆款率</th><th class="num">曝光占比</th></tr>';
  var body = list.map(function(x){
    var avg = x.viewsN ? x.views / x.viewsN : 0;
    var hr = x.n ? x.hit / x.n * 100 : 0;
    var share = allViews ? x.views / allViews * 100 : 0;
    return '<tr>'+
      '<td>'+esc(x.topic)+'</td>'+
      '<td class="num">'+x.n+'</td>'+
      '<td class="num">'+fmt(x.views)+'</td>'+
      '<td class="num">'+fmt(Math.round(avg))+'</td>'+
      '<td class="num"'+(x.hit?' style="color:#b3202a;font-weight:600"':'')+'>'+x.hit+'</td>'+
      '<td class="num">'+hr.toFixed(1)+'%</td>'+
      '<td class="num">'+share.toFixed(1)+'%</td>'+
    '</tr>';
  }).join('');

  var sum = '<tr style="border-top:1px solid #e6e8ec">'+
    '<td style="color:#4a5058">合计</td>'+
    '<td class="num">'+totalN+'</td>'+
    '<td class="num">'+fmt(allViews)+'</td>'+
    '<td class="num">'+fmt(Math.round(allViews/Math.max(1,totalN)))+'</td>'+
    '<td class="num">'+totalHit+'</td>'+
    '<td class="num">'+(totalHit/totalN*100).toFixed(1)+'%</td>'+
    '<td class="num">100%</td></tr>';

  host.innerHTML = '<table class="cad-table"><thead>'+head+'</thead><tbody>'+body+sum+'</tbody></table>';
  var sb = $('#topicSub');
  if(sb) sb.textContent = '按标题 AI 打标聚合 · 共 ' + totalN + ' 条 · ' + (t.tags ? t.tags.length + ' 个主题 · ' : '') + '随平台/账号筛选 · 更新于 ' + (t.updated || '—');
}

function renderRanking(dates){
  var ag = aggregate(dates);
  var rows = ag.rows.slice();

  /* 爆款汇总：区间内多少条、几条爆款、爆款率，并按平台拆 */
  (function(){
    var box = $('#hitSum');
    if(!box) return;
    var judged = rows.filter(function(r){ return hitRule(r.platform); });
    if(!judged.length){
      box.innerHTML = '<span class="hs-main">所选区间没有可判定爆款的内容</span>';
      return;
    }
    var hits = judged.filter(function(r){ return isHit(r, r.platform); });
    var rate = judged.length ? hits.length / judged.length * 100 : 0;
    var byPf = {};
    judged.forEach(function(r){
      if(!byPf[r.platform]) byPf[r.platform] = {n:0, h:0};
      byPf[r.platform].n++;
      if(isHit(r, r.platform)) byPf[r.platform].h++;
    });
    var seg = Object.keys(byPf).map(function(k){
      return esc(PF_NAME[k] || k) + ' ' + byPf[k].h + '/' + byPf[k].n;
    }).join('　');
    var rules = Object.keys(state.goals && state.goals.hitRules || {})
      .filter(function(k){ return byPf[k]; })
      .map(function(k){ return esc(PF_NAME[k] || k) + ' ' + esc(hitRule(k).label); }).join('；');
    box.innerHTML =
      '<span class="hs-main">可判定 ' + judged.length + ' 条（区间共 ' + rows.length + ' 条）· <b>爆款 ' + hits.length +
      ' 条</b> · 爆款率 <b>' + rate.toFixed(1) + '%</b></span>' +
      '<span class="hs-sub">分平台 ' + seg + '　｜　标准：' + rules + '</span>';
  })();

  function put(el, list, fmtVal, valLabel, hint){
    if(!list.length){
      $(el).innerHTML = '<li style="color:#8a9099;font-size:12.5px;padding:14px 0;border:none;line-height:1.7">'+
        (hint || '所选区间内没有内容')+'</li>';
      return;
    }
    $(el).innerHTML = list.slice(0,20).map(function(r,i){
      return '<li><div class="no'+(i<3?' top':'')+'">'+(i+1)+'</div><div class="body">'+
        '<div class="tt">'+(r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">'+esc(r.title||'(无标题)')+'</a>':esc(r.title||'(无标题)'))+'</div>'+
        '<div class="mt">'+esc(PF_NAME[r.platform]||'')+' · '+esc(r.account)+' · '+esc(shortDate(r.date))+'</div></div>'+
        '<div class="val">'+fmtVal(r)+'</div></li>';
    }).join('');
  }

  var byViews = rows.filter(function(r){ return num(r.views)>0; }).sort(function(a,b){ return num(b.views)-num(a.views); });
  put('#rkViews', byViews, function(r){ return fmt(r.views); }, '曝光');

  var byEng = rows.filter(function(r){ return engagement(r)!==null; }).sort(function(a,b){ return engagement(b)-engagement(a); });
  put('#rkEng', byEng, function(r){ return (engagement(r)*100).toFixed(2)+'%'; }, '互动率');

  var byFans = rows.filter(function(r){ return r.follows!==null && r.follows!==undefined && num(r.follows)>0; }).sort(function(a,b){ return num(b.follows)-num(a.follows); });
  put('#rkFans', byFans, function(r){ return '+'+fmt(r.follows); }, '涨粉',
      '所选区间没有内容涨粉数据。<br>涨粉数次日结算，当天的内容还显示「—」；公众号取「阅读后关注人数」，为 0 表示当天没人因这篇文章关注。换「近7天」或「本月」通常就有数据。');
}

/* ---------- render: health ---------- */
function renderCadence(){
  var host = $('#cadence');
  if(!host) return;

  var now = new Date();
  var ym = now.getFullYear() + '-' + ('0'+(now.getMonth()+1)).slice(-2);
  var today = ymd(now);
  var cfg = goalsFor(ym);
  var plans = (cfg && cfg.plans) || {};
  var ids = Object.keys(plans);

  // 只看已过完的自然日（今天的数据还没结算）
  var ds = monthDates(ym).filter(function(d){ return d < today; });
  if(!ds.length){
    // 月初没数据时回退到最近 14 天，避免整块空白
    ds = state.dates.filter(function(d){ return d < today; }).slice(-14);
  }
  if(!ds.length){
    host.innerHTML = '<div class="empty" style="border:none">还没有完整日数据（昨天的数据要到今天中午才结算）</div>';
    return;
  }

  var nameOf = {};
  activeAccounts().forEach(function(a){ nameOf[a.id] = a.name; });

  var warns = [];
  var noteMap = {};

  function countOn(id, dt){
    var a = accOf(dayObj(dt), id);
    return a ? num(a.postCount) : 0;
  }

  // 日阈值：按计划的 50% 向下容差，避免 3.6 篇这种小数把「日更 3 篇」误判为断更
  function minDayOf(plan){ return Math.max(1, Math.round(plan * 0.5)); }

  /* ---- 已配置计划的账号（公众号日更） ---- */
  ids.forEach(function(id){
    var plan = num(plans[id]);
    var minDay = minDayOf(plan);
    var run = 0, maxRun = 0;
    var sum = 0;
    ds.forEach(function(dt){
      var n = countOn(id, dt);
      sum += n;
      if(n < minDay){ run++; if(run > maxRun) maxRun = run; }
      else run = 0;
    });
    var expect = plan * ds.length;
    var gap = expect ? (sum - expect) / expect * 100 : 0;
    noteMap[id] = {plan:plan, minDay:minDay, sum:sum, expect:expect, gap:gap};

    if(maxRun >= 3){
      warns.push(nameOf[id] || id + ' 连续 ' + maxRun + ' 天低于 ' + minDay + ' 篇（断更风险）');
    } else if(gap <= -15){
      warns.push((nameOf[id] || id) + ' 累计 ' + sum + ' 篇，落后计划 ' + Math.abs(gap).toFixed(0) + '%（应发 ' + Math.round(expect) + ' 篇）');
    }
  });

  var show = ds.slice(-14).reverse();
  var head = '<tr><th>日期</th>' + ids.map(function(id){
    var m = noteMap[id];
    return '<th class="num">' + esc(nameOf[id] || id) +
      '<br><span class="cad-th-sub">计划 ' + m.plan + '/天 · &lt;' + m.minDay + ' 篇预警</span>' +
      '<br><span class="cad-th-sub">本月 ' + m.sum + ' / ' + Math.round(m.expect) + ' 篇</span></th>';
  }).join('') + '</tr>';

  var body = show.map(function(dt){
    var tds = ids.map(function(id){
      var n = countOn(id, dt);
      var low = n < noteMap[id].minDay;
      return '<td class="num ' + (low ? 'cad-low' : 'cad-ok') + '">' + n + '</td>';
    }).join('');
    return '<tr><td>' + dt.slice(5) + '</td>' + tds + '</tr>';
  }).join('');

  var table = '<table class="cad-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';

  /* ---- 其余账号：以自身本月日均做基线，看是否明显掉速 ---- */
  var others = activeAccounts().filter(function(a){ return ids.indexOf(a.id) < 0; });
  var rowsOther = [];
  others.forEach(function(a){
    var vals = ds.map(function(dt){ return countOn(a.id, dt); });
    var total = vals.reduce(function(x, y){ return x + y; }, 0);
    if(!total) return;                      // 本月完全没发内容的不进表（另有完整性页看缺失）
    var avg = total / Math.max(1, ds.length);
    var last3 = vals.slice(-3);
    var last3Avg = last3.reduce(function(x, y){ return x + y; }, 0) / Math.max(1, last3.length);
    var dev = avg ? (last3Avg - avg) / avg * 100 : 0;
    var label, cls;
    if(last3Avg < avg * 0.3 && total >= 5){ label = '近3天明显掉速'; cls = 'cad-low'; }
    else if(dev <= -40 && total >= 5){ label = '近3天偏低'; cls = 'cad-low'; }
    else { label = '正常'; cls = 'cad-ok'; }
    rowsOther.push({name: a.name, pf: a.platform, total: total, avg: avg, l3: last3Avg, dev: dev, label: label, cls: cls});
  });

  var otherTable = '';
  if(rowsOther.length){
    var oh = '<tr><th>账号</th><th class="num">本月篇数</th><th class="num">日均</th>' +
      '<th class="num">近3天日均</th><th class="num">较自身</th><th>状态</th></tr>';
    var ob = rowsOther.map(function(r){
      return '<tr><td>' + esc(r.name) + '</td>' +
        '<td class="num">' + r.total + '</td>' +
        '<td class="num">' + r.avg.toFixed(1) + '</td>' +
        '<td class="num">' + r.l3.toFixed(1) + '</td>' +
        '<td class="num">' + (r.dev >= 0 ? '+' : '') + r.dev.toFixed(0) + '%</td>' +
        '<td class="' + r.cls + '">' + r.label + '</td></tr>';
    }).join('');
    otherTable = '<div class="cad-sec-title">其余账号（未设计划，按自身本月日均做基线）</div>' +
      '<table class="cad-table"><thead>' + oh + '</thead><tbody>' + ob + '</tbody></table>';
  }

  var bar = warns.length
    ? '<div class="cad-warn-bar">⚠ ' + warns.map(esc).join('；') + '</div>'
    : '<div class="cad-ok-bar">✓ 发布节奏正常：没有连续断更，累计进度与计划偏差在 15% 以内</div>';

  host.innerHTML = bar + table + otherTable;
}

function renderHealth(dates){
  var cal = $('#cal');
  var all = state.dates;
  if(!all.length){
    cal.innerHTML = '<div class="empty" style="grid-column:1/-1"><strong>还没有任何采集记录</strong>采集任务首次运行后，这里会显示每天的数据完整度。</div>';
    $('#missingList').innerHTML=''; $('#hlSub').textContent='';
    return;
  }

  var target = dates.length ? dates[dates.length-1] : all[all.length-1];
  var d = parseYmd(target);
  var y = d.getFullYear(), m = d.getMonth();
  var first = new Date(y,m,1), days = new Date(y,m+1,0).getDate();
  var offset = (first.getDay()+6)%7; // 周一为第一列

  $('#hlSub').textContent = y+' 年 '+(m+1)+' 月';

  var html = ['一','二','三','四','五','六','日'].map(function(w){ return '<div class="hd">'+w+'</div>'; }).join('');
  for(var i=0;i<offset;i++) html += '<div class="cell blank"></div>';
  for(var dd=1; dd<=days; dd++){
    var ds = y+'-'+pad2(m+1)+'-'+pad2(dd);
    var day = dayObj(ds);
    var cls = '';
    if(day){
      var st = statusOf(day);
      cls = st==='ok' ? 'ok' : 'part';
    }
    html += '<div class="cell '+cls+'" title="'+ds+'">'+dd+'</div>';
  }
  cal.innerHTML = html;

  var rows = [];
  state.days.forEach(function(day){
    var nc = (day.meta && day.meta.noContent) || [];
    var src = (day.meta && day.meta.sources) ? day.meta.sources : {};
    var bad = Object.keys(src).filter(function(k){ return src[k]!=='ok'; }).map(function(k){ return PF_NAME[k]||k; });
    if(bad.length) rows.push({date:day.date, list:bad, kind:'miss'});
    else if(nc.length) rows.push({date:day.date, list:nc, kind:'none'});
  });

  var miss = rows.filter(function(r){ return r.kind==='miss'; });
  if(!rows.length){
    $('#missingList').innerHTML = '<div style="font-size:13px;color:#515863">最近 '+state.days.length+' 天所有平台的采集都完整，每天也都有内容发布。</div>';
  } else if(!miss.length){
    $('#missingList').innerHTML = '<div style="font-size:13px;color:#515863;margin-bottom:6px">采集完整，没有失败。下面只是当天没发内容的平台（正常现象）：</div>' +
      rows.slice(-14).reverse().map(function(x){
        return '<div style="display:flex;gap:14px;font-size:12.5px;padding:6px 0;border-bottom:1px solid #f1f3f6">'+
          '<span style="width:88px;color:#8a9099">'+x.date+'</span>'+
          '<span style="color:#8a9099">未发布：'+esc(x.list.join('、'))+'</span></div>';
      }).join('');
  } else {
    $('#missingList').innerHTML = miss.slice(-14).reverse().map(function(x){
      return '<div style="display:flex;gap:14px;font-size:13px;padding:7px 0;border-bottom:1px solid #f1f3f6">'+
        '<span style="width:88px;color:#8a9099">'+x.date+'</span>'+
        '<span style="color:#b3202a">待补：'+esc(x.list.join('、'))+'</span></div>';
    }).join('');
  }
}
function statusOf(day){
  var s = day.meta && day.meta.sources ? day.meta.sources : null;
  if(!s) return 'part';
  var keys = Object.keys(s);
  if(!keys.length) return 'part';
  return keys.every(function(k){ return s[k]==='ok'; }) ? 'ok' : 'part';
}

/* ---------- filters ---------- */
function buildFilters(){
  var years = {}, months = {}, daysMap = {};
  state.dates.forEach(function(d){
    var p = d.split('-');
    years[p[0]] = 1; months[p[1]] = 1; daysMap[p[2]] = 1;
  });

  var ySel = $('#selYear'), mSel = $('#selMonth'), dSel = $('#selDay');
  ySel.innerHTML = '<option value="all">全部年份</option>' + Object.keys(years).sort().map(function(y){
    return '<option value="'+y+'">'+y+' 年</option>';
  }).join('');
  mSel.innerHTML = '<option value="all">全部月份</option>' + Object.keys(months).sort().map(function(m){
    return '<option value="'+m+'">'+parseInt(m,10)+' 月</option>';
  }).join('');
  dSel.innerHTML = '<option value="all">全部日期</option>' + Object.keys(daysMap).sort().map(function(d){
    return '<option value="'+d+'">'+parseInt(d,10)+' 日</option>';
  }).join('');

  ySel.value = state.year; mSel.value = state.month; dSel.value = state.day;

  ySel.onchange = function(){ state.year = this.value; syncRange(); render(); };
  mSel.onchange = function(){ state.month = this.value; syncRange(); render(); };
  dSel.onchange = function(){ state.day = this.value; render(); };

  var pfBox = $('#pfChips');
  state.platforms.forEach(function(p){
    var b = document.createElement('button');
    b.className = 'chip on';
    b.innerHTML = '<i class="dot" style="background:'+p.color+'"></i>'+p.name;
    b.onclick = function(){
      state.pf[p.key] = !state.pf[p.key];
      b.classList.toggle('on', !!state.pf[p.key]);
      buildAccountChips();
      render();
    };
    pfBox.appendChild(b);
  });

  buildAccountChips();
}

function buildAccountChips(){
  var box = $('#acChips');
  box.innerHTML = '<span class="lab">账号</span>';
  state.accounts.filter(function(a){ return state.pf[a.platform]; }).forEach(function(a){
    var b = document.createElement('button');
    b.className = 'chip' + (state.ac[a.id] ? ' on' : '');
    b.innerHTML = '<i class="dot" style="background:'+PF_COLOR[a.platform]+'"></i>'+esc(a.name);
    b.onclick = function(){
      state.ac[a.id] = !state.ac[a.id];
      b.classList.toggle('on', !!state.ac[a.id]);
      render();
    };
    box.appendChild(b);
  });
}

function syncRange(){
  var ySel=$('#selYear'), mSel=$('#selMonth'), dSel=$('#selDay');
  mSel.disabled = state.year==='all';
  dSel.disabled = state.year==='all' || state.month==='all';
  if(state.year==='all'){ state.month='all'; state.day='all'; mSel.value='all'; dSel.value='all'; }
  else if(state.month==='all'){ state.day='all'; dSel.value='all'; }
}

function quickRange(q){
  state.year='all'; state.month='all'; state.day='all';
  if(!state.dates.length){ syncRange(); $('#selYear').value='all'; $('#selMonth').value='all'; $('#selDay').value='all'; return; }
  var last = state.dates[state.dates.length-1];
  if(q==='all'){ /* 保持全部 */ }
  else {
    var target = last;
    if(q==='today'){ var t = ymd(new Date()); if(state.dates.indexOf(t)>=0) target = t; }
    if(q==='yest'){
      var y2 = ymd(new Date(Date.now()-86400000));
      if(state.dates.indexOf(y2)>=0) target = y2;
      else {
        for(var i=state.dates.length-1;i>=0;i--){
          if(state.dates[i] <= y2){ target = state.dates[i]; break; }
        }
      }
    }
    if(q==='7' || q==='30'){
      var n = q==='7'?7:30;
      var startIdx = state.dates.length - n;
      if(startIdx>0) state.dates.slice(0,startIdx).forEach(function(){});
      state.rangeStart = state.dates[Math.max(0,startIdx)];
      state.year = 'all'; state.month='all'; state.day='all';
      state.customRange = [state.rangeStart, last];
      $('#selYear').value = 'all';
      $('#selMonth').value = 'all';
      $('#selDay').value = 'all';
      return;
    }
    if(q==='month'){
      var p = last.split('-');
      state.year = p[0]; state.month = p[1];
    }
    if(q==='today' || q==='yest'){
      var p2 = target.split('-');
      state.year = p2[0]; state.month = p2[1]; state.day = p2[2];
    }
  }
  state.customRange = null;
  syncRange();
  $('#selYear').value = state.year;
  $('#selMonth').value = state.month;
  $('#selDay').value = state.day;
}

function currentDates(){
  if(state.customRange){
    return state.dates.filter(function(d){ return d>=state.customRange[0] && d<=state.customRange[1]; });
  }
  return filteredDates();
}

/* ---------- views ---------- */
var TITLES = {
  dashboard: ['总览',''],
  accounts: ['账号',''],
  content: ['内容明细',''],
  compare: ['平台对比',''],
  ranking: ['内容榜单',''],
  health: ['数据完整性','']
};

function setView(v){
  state.view = v;
  $$('#nav button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-view')===v); });
  $$('.view').forEach(function(s){ s.classList.toggle('on', s.id==='v-'+v); });
  $('#pageTitle').innerHTML = TITLES[v][0] + '<small id="pageSub"></small>';
  try{ history.replaceState(null, '', '?view='+v); }catch(e){}
  // 账号页默认看本月（用户手动改过区间后不再覆盖）
  if(v==='accounts' && !state.rangeTouched && state.dates.length){
    quickRange('month');
    $$('#quick button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-q')==='month'); });
  }
  render();
}

function render(){
  var dates = currentDates();
  var sub = dates.length ? (dates.length===1 ? dates[0] : dates[0]+' ~ '+dates[dates.length-1]+'（'+dates.length+' 天）') : '无数据';
  if(dates.length && dates.indexOf(ymd(new Date()))>=0){
    sub += '｜含今天实时数据（涨粉、净增次日结算，当天显示 —）';
  }
  var ps = $('#pageSub');
  if(ps) ps.textContent = sub;
  $('#footRange').textContent = sub;
  var upd = state.days.length ? '数据截至 ' + state.days[state.days.length-1].date : '等待首次采集';
  $('#footUpdated').textContent = upd;

  if(state.view==='dashboard'){ renderKPI(dates); renderTrend(dates); renderShare(dates); renderFanShare(dates); renderPdShare(dates); }
  if(state.view==='accounts') renderAccounts(dates);
  if(state.view==='content') renderContent(dates);
  if(state.view==='compare'){ renderCompare(dates); renderCompareTrend(dates); }
  if(state.view==='ranking'){ renderRanking(dates); renderTopics(dates); }
  if(state.view==='health'){ renderCadence(); renderHealth(dates); }
}

/* ---------- boot ---------- */
function boot(){
  Promise.all([
    fetch('data/accounts.json', {cache:'no-store'}).then(function(r){ return r.json(); }),
    fetch('data/index.json', {cache:'no-store'}).then(function(r){ return r.json(); }).catch(function(){ return {days:[]}; })
  ]).then(function(res){
    var acc = res[0], idx = res[1];
    state.platforms = acc.platforms || [];
    state.accounts = acc.accounts || [];
    state.platforms.forEach(function(p){ PF_NAME[p.key]=p.name; PF_COLOR[p.key]=p.color; state.pf[p.key]=true; });
    PF_NAME['private_domain'] = '私域量';
    state.accounts.forEach(function(a){ ACC[a.id]=a; state.ac[a.id]=true; });
    state.days = (idx.days||[]).slice().sort(function(a,b){ return a.date<b.date?-1:1; });
    state.dates = state.days.map(function(d){ return d.date; });
    state.dataStamp = idx.updatedAt || '';

    fetch('data/goals.json?t=' + Date.now()).then(function(r){ return r.json(); })
      .then(function(g){ state.goals = g; render(); })
      .catch(function(){});
    fetch('data/topics.json?t=' + Date.now()).then(function(r){ return r.json(); })
      .then(function(t){ state.topics = t; render(); })
      .catch(function(){});
    initFoldUI();
    buildFilters();
    watchData();
    // 统计口径默认 T-1：优先落在昨天（完整自然日）
    if(state.dates.length){
      var qr = (location.search.match(/range=([a-z0-9]+)/) || [])[1];
      var initQ = qr || '7';
      quickRange(initQ);
      $$('#quick button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-q')===initQ); });
    }
    var qv = (location.search.match(/view=([a-z]+)/) || [])[1];
    if(qv && TITLES[qv]){
      state.view = qv;
      $$('#nav button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-view')===qv); });
      $$('.view').forEach(function(s){ s.classList.toggle('on', s.id==='v-'+qv); });
      $('#pageTitle').innerHTML = TITLES[qv][0] + '<small id="pageSub"></small>';
      if(qv==='accounts' && state.dates.length){
        quickRange('month');
        $$('#quick button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-q')==='month'); });
      }
    }
    if(!state.dates.length){
      $('#footRange').textContent = '等待首次采集';
      $('#footUpdated').textContent = '数据截至 —';
    }
    var qm = (location.search.match(/metric=([a-zA-Z]+)/) || [])[1];
    if(qm){
      state.metric = qm;
      $$('#swFans button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-m')===qm); });
    }
    render();

    $$('#nav button').forEach(function(b){
      b.onclick = function(){ setView(b.getAttribute('data-view')); };
    });
    $$('#quick button').forEach(function(b){
      b.onclick = function(){
        if(b.getAttribute('data-q')==='custom'){ toggleCustom(); return; }
        state.rangeTouched = true;
        $$('#quick button').forEach(function(x){ x.classList.remove('on'); });
        b.classList.add('on');
        $('#rangeCustom').style.display = 'none';
        quickRange(b.getAttribute('data-q'));
        render();
      };
    });

    function toggleCustom(){
      var box = $('#rangeCustom');
      var open = box.style.display === 'flex';
      if(open){ box.style.display='none'; return; }
      var ds = state.dates.length ? state.dates[0] : '', de = state.dates.length ? state.dates[state.dates.length-1] : '';
      ['#dStart','#dEnd'].forEach(function(id){
        var el = $(id);
        if(ds){ el.min = ds; el.max = de; }
        if(!el.value){ el.value = ds || ''; }
      });
      if(!$('#dEnd').value) $('#dEnd').value = de;
      box.style.display = 'flex';
    }

    $('#btnApply').onclick = function(){
      var s = $('#dStart').value, e = $('#dEnd').value;
      if(!s || !e) return;
      if(s > e){ var t = s; s = e; e = t; }
      state.customRange = [s, e];
      state.rangeTouched = true;
      state.year='all'; state.month='all'; state.day='all';
      $('#selYear').value='all'; $('#selMonth').value='all'; $('#selDay').value='all';
      $$('#quick button').forEach(function(x){ x.classList.remove('on'); });
      var cb = document.querySelector('#quick button[data-q="custom"]');
      if(cb) cb.classList.add('on');
      render();
    };
    $$('#swFans button').forEach(function(b){
      b.onclick = function(){
        $$('#swFans button').forEach(function(x){ x.classList.remove('on'); });
        b.classList.add('on');
        state.metric = b.getAttribute('data-m');
        render();
      };
    });
    $$('#swCmp button').forEach(function(b){
      b.onclick = function(){
        $$('#swCmp button').forEach(function(x){ x.classList.remove('on'); });
        b.classList.add('on');
        state.cmpMetric = b.getAttribute('data-m');
        render();
      };
    });
  }).catch(function(err){
    console.error(err);
    $('#footRange').textContent = '数据加载失败';
  });
}

/* ---------- 侧栏 / 筛选 折叠（状态记忆） ---------- */
function applySideMini(mini){
  document.body.classList.toggle('side-mini', !!mini);
  try{ localStorage.setItem('ui_side_mini', mini ? '1' : '0'); }catch(e){}
}

function applyFiltersFold(fold){
  var tb = document.querySelector('.topbar');
  if(!tb) return;
  tb.classList.toggle('fold', !!fold);
  var b = document.getElementById('btnFilters');
  if(b) b.textContent = fold ? '展开筛选 ›' : '收起筛选 ‹';
  try{ localStorage.setItem('ui_filters_fold', fold ? '1' : '0'); }catch(e){}
}

function initFoldUI(){
  var mini = false, fold = false;
  try{
    mini = localStorage.getItem('ui_side_mini') === '1';
    fold = localStorage.getItem('ui_filters_fold') === '1';
  }catch(e){}
  applySideMini(mini);
  applyFiltersFold(fold);

  var bs = document.getElementById('btnSide');
  if(bs) bs.addEventListener('click', function(){ applySideMini(true); });
  var bo = document.getElementById('btnSideOpen');
  if(bo) bo.addEventListener('click', function(){ applySideMini(false); });
  var bf = document.getElementById('btnFilters');
  if(bf) bf.addEventListener('click', function(){
    var tb = document.querySelector('.topbar');
    applyFiltersFold(!tb.classList.contains('fold'));
  });

  // 键盘快捷键：F 折叠筛选，S 折叠侧栏
  document.addEventListener('keydown', function(e){
    if(e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if(e.key === 'f' || e.key === 'F'){
      var tb = document.querySelector('.topbar');
      applyFiltersFold(!tb.classList.contains('fold'));
    }
    if(e.key === 's' || e.key === 'S'){
      applySideMini(!document.body.classList.contains('side-mini'));
    }
  });
}

/* 数据自动跟随：每 3 分钟探一次 index.json 的 updatedAt，变了就刷新
   （目标进度 / 爆款 / 发布节奏 都是每次渲染现算，数据一换它们自动跟着变） */
function watchData(){
  if(state._watchTimer) clearInterval(state._watchTimer);
  state._watchTimer = setInterval(function(){
    fetch('data/index.json?t=' + Date.now(), {cache:'no-store'})
      .then(function(r){ return r.json(); })
      .then(function(idx){
        if(idx.updatedAt && idx.updatedAt !== state.dataStamp){
          state.dataStamp = idx.updatedAt;
          location.reload();
        }
      })
      .catch(function(){});
  }, 180000);
}

document.addEventListener('DOMContentLoaded', boot);
})();
