try{document.documentElement.setAttribute("data-theme",localStorage.getItem("ep-theme")||"toi")}catch(e){document.documentElement.setAttribute("data-theme","toi")}

(function(){var t0=Date.now();function hide(){var s=document.getElementById('splash');if(!s)return;var w=Math.max(0,1300-(Date.now()-t0));setTimeout(function(){s.classList.add('out');setTimeout(function(){if(s.parentNode)s.parentNode.removeChild(s);},520);},w);}if(document.readyState==='complete')hide();else window.addEventListener('load',hide);setTimeout(hide,4000);})();
