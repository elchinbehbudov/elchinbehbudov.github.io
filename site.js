window.EB=(function(){
  function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
  var AY=["yanvar","fevral","mart","aprel","may","iyun","iyul","avqust","sentyabr","oktyabr","noyabr","dekabr"];
  function fmt(d){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d||"");return m&&AY[m[2]-1]?+m[3]+" "+AY[m[2]-1]+" "+m[1]:"";}
  function loadArticles(){
    return fetch("meqaleler/index.json",{cache:"no-cache"}).then(function(r){
      if(!r.ok)return [];
      return r.json();
    }).then(function(d){
      if(!Array.isArray(d))return [];
      return d.filter(function(a){return a&&a.title&&/^[\w-]+$/.test(a.slug||"");})
        .sort(function(a,b){return String(b.date||"").localeCompare(String(a.date||""));});
    }).catch(function(){return [];});
  }
  function url(a){return /^[\w-]+\.html$/.test(a.page||"")?a.page:"meqale.html?m="+a.slug;}
  /* paylas duymesi yalniz sahibin brauzerinde: ?paylas=1 acir, ?paylas=0 baglayir */
  function owner(){
    var q=new URLSearchParams(location.search).get("paylas");
    try{
      if(q==="1")localStorage.setItem("eb_paylas","1");
      if(q==="0")localStorage.removeItem("eb_paylas");
      if(q!==null)history.replaceState(null,"",location.pathname);
      return localStorage.getItem("eb_paylas")==="1";
    }catch(e){return q==="1";}
  }
  function article(slug,el){
    function fail(){el.textContent="Yazı tapılmadı.";}
    if(!/^[\w-]+$/.test(slug))return fail();
    fetch("meqaleler/"+slug+".md",{cache:"no-cache"}).then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(t){
      el.innerHTML=md(t);
      var h=el.querySelector("h1"),c=document.querySelector('link[rel="canonical"]'),p=document.createElement("div");
      if(h)document.title=h.textContent+" | Elchin Behbudov";
      if(!owner())return;
      p.className="share";
      p.innerHTML='<p>Bu düyməni yalnız sən görürsən.</p><a class="btn" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(c?c.href:location.href)+'">LinkedIn-də paylaş</a>';
      el.appendChild(p);
    }).catch(fail);
  }
  function renderList(el,list){
    el.innerHTML=list.map(function(a){
      return '<a class="card" href="'+url(a)+'"><h3>'+esc(a.title)+'</h3>'+
        (a.date?'<span class="meta" style="margin:0">'+fmt(a.date)+'</span>':'')+
        (a.summary?'<p>'+esc(a.summary)+'</p>':'')+'</a>';
    }).join("");
  }
  function inline(s){
    return esc(s)
      .replace(/`([^`]+)`/g,"<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g,"<em>$1</em>")
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,function(m,a,u){return /^\s*javascript:/i.test(u)?"":'<img src="'+u+'" alt="'+a+'">';})
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,function(m,t,u){return '<a href="'+(/^\s*javascript:/i.test(u)?"#":u)+'">'+t+"</a>";});
  }
  /* Python ucun VS Code Dark+ rengleri */
  var FLOW=/^(import|from|as|with|try|except|finally|raise|return|yield|if|elif|else|for|while|in|break|continue|pass|assert|async|await|del)$/,
      WORD=/^(def|class|lambda|and|or|not|is|None|True|False|global|nonlocal)$/,
      TYPE=/^(str|int|float|bool|list|dict|set|tuple|bytes|object|type)$/;
  function sp(c,t){return '<span class="'+c+'">'+esc(t)+"</span>";}
  function pstr(p,q,body){
    var f=/f/i.test(p),raw=/r/i.test(p),o=p?sp("k",p):"",re=f?/\{\{|\}\}|\{([^{}]*)\}|\\./g:/\\./g,i=0,m;
    o+=sp("s",q);
    while((m=re.exec(body))){
      if(m.index>i)o+=sp("s",body.slice(i,m.index));
      if(m[1]!==undefined)o+=sp("k","{")+py(m[1])+sp("k","}");
      else o+=sp(m[0][0]==="\\"&&!raw?"e":"s",m[0]);
      i=re.lastIndex;
    }
    return o+(i<body.length?sp("s",body.slice(i)):"")+sp("s",q);
  }
  function py(src){
    var re=/(#[^\n]*)|([rbfuRBFU]{0,2})("""|\x27\x27\x27)([\s\S]*?)\3|([rbfuRBFU]{0,2})(["\x27])((?:\\.|(?!\6)[^\\\n])*)\6|(\b\d+(?:\.\d+)?\b)|([^\W\d]\w*)/g,o="",i=0,m,prev="";
    while((m=re.exec(src))){
      var gap=src.slice(i,m.index);o+=esc(gap);
      i=re.lastIndex;
      if(m[1])o+=sp("c",m[1]);
      else if(m[3])o+=pstr(m[2],m[3],m[4]);
      else if(m[6])o+=pstr(m[5],m[6],m[7]);
      else if(m[8])o+=sp("n",m[8]);
      else{
        var w=m[9],call=/^\s*\(/.test(src.slice(i)),c="v";
        if(FLOW.test(w))c="f";else if(WORD.test(w))c="k";
        else if(prev==="class"||TYPE.test(w)||/^[A-Z]\w*[a-z]/.test(w))c="t";
        else if(prev==="def"||call)c="d";
        o+=sp(c,w);prev=w;
      }
    }
    return o+esc(src.slice(i));
  }
  var LI=/^\s*([-*]|\d+\.)\s+/;
  function md(src){
    var L=src.replace(/\r/g,"").split("\n"),out=[],i=0;
    while(i<L.length){
      var l=L[i],h;
      if(/^```/.test(l)){var b=[],lang=l.slice(3).trim().toLowerCase();i++;while(i<L.length&&!/^```/.test(L[i])){b.push(L[i]);i++;}i++;out.push(lang?'<pre class="vs" tabindex="0"><code>'+(lang==="python"?py(b.join("\n")):esc(b.join("\n")))+"</code></pre>":"<pre><code>"+esc(b.join("\n"))+"</code></pre>");continue;}
      if((h=l.match(/^(#{1,3})\s+(.*)/))){out.push("<h"+h[1].length+">"+inline(h[2])+"</h"+h[1].length+">");i++;continue;}
      if(/^---+\s*$/.test(l)){out.push("<hr>");i++;continue;}
      if(/^>\s?/.test(l)){var q=[];while(i<L.length&&/^>\s?/.test(L[i])){q.push(L[i].replace(/^>\s?/,""));i++;}out.push("<blockquote>"+inline(q.join(" "))+"</blockquote>");continue;}
      if(LI.test(l)){var ord=/^\s*\d+\./.test(l),it=[];while(i<L.length&&LI.test(L[i])){it.push("<li>"+inline(L[i].replace(LI,""))+"</li>");i++;}out.push((ord?"<ol>":"<ul>")+it.join("")+(ord?"</ol>":"</ul>"));continue;}
      if(!l.trim()){i++;continue;}
      var p=[];
      while(i<L.length&&L[i].trim()&&!/^(#{1,3}\s|```|>|---+\s*$)/.test(L[i])&&!LI.test(L[i])){p.push(L[i]);i++;}
      if(!p.length){i++;continue;}
      out.push("<p>"+inline(p.join(" "))+"</p>");
    }
    return out.join("\n");
  }
  /* "Video dersler" menyusu videolar.json-da ilk video olanda ozu gorunur */
  var videos=fetch("videolar.json",{cache:"no-cache"}).then(function(r){return r.ok?r.json():[];}).catch(function(){return [];}).then(function(v){
    v=(Array.isArray(v)?v:[]).filter(function(x){return x&&/^[\w-]{11}$/.test(x.youtube||"");});
    var a=document.getElementById("menu-video");if(a)a.hidden=!v.length;
    return v;
  });
  return {videos:videos,loadArticles:loadArticles,renderList:renderList,article:article,url:url,md:md,esc:esc,fmt:fmt};
})();
