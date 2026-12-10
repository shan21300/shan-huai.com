/* Temporarily hidden projects — the ONE list to edit.
   For every project listed here:
   - the server (worker.js on Cloudflare, .claude/dev-server.py locally) answers its URL with a
     404 "not available" page (unavailable.html), so saved / shared links stop working;
   - in the browser, every cover / link / panel for it (landing carousel, /projects, Bio
     "Selected Work", /commercial reel) is removed before the page's own scripts read those
     lists, and its project section is taken out of the page and the router, so nothing
     (in-page links, back/forward) can show it.
   The project markup stays in index.html, so bringing one back is just deleting its line.
   Keep the  "id": "/path"  format on one line each: the servers read this file as text. */
window.HIDDEN_PROJECTS = {
  // "LOCAL REMOTE HIDE" — currently OFF. To turn it on, remove the "//" from these five lines
  // (commented lines are ignored by the browser, worker.js and the dev server alike).
  // "proj-sub": "/project/sub",
  // "proj-heysong": "/project/heysong-sarsaparilla",
  // "proj-frometo": "/project/frometo",
  // "proj-hippogarage": "/project/hippo-garage",
  // "proj-locallocalpark": "/project/local-local-park"
};

(function(){
  var hidden = window.HIDDEN_PROJECTS;
  Object.keys(hidden).forEach(function(id){
    // Covers: remove the list item (or the panel itself) so lists close up and scripts never see them.
    // Skips the commercial page's hit area / "view project" link, which the reel script re-points.
    document.querySelectorAll('[data-nav="' + id + '"]').forEach(function(el){
      if(el.id === "ct-hit" || el.id === "ct-open") return;
      var li = el.parentNode && el.parentNode.tagName === "LI" ? el.parentNode : el;
      li.parentNode && li.parentNode.removeChild(li);
    });
    // The project page itself (index.html): gone from the document, so its media never loads
    // and the router has nothing to swap to.
    var sec = document.getElementById(id);
    if(sec && sec.tagName === "SECTION") sec.parentNode.removeChild(sec);
  });
})();
