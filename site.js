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
  function renderList(el,list){
    el.innerHTML=list.map(function(a){
      return '<a class="card" href="meqale.html?m='+a.slug+'"><h3>'+esc(a.title)+'</h3>'+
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
  var LI=/^\s*([-*]|\d+\.)\s+/;
  function md(src){
    var L=src.replace(/\r/g,"").split("\n"),out=[],i=0;
    while(i<L.length){
      var l=L[i],h;
      if(/^```/.test(l)){var b=[];i++;while(i<L.length&&!/^```/.test(L[i])){b.push(L[i]);i++;}i++;out.push("<pre><code>"+esc(b.join("\n"))+"</code></pre>");continue;}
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
  return {loadArticles:loadArticles,renderList:renderList,md:md,esc:esc,fmt:fmt};
})();
