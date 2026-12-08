/* Temporarily hidden projects.
   Every cover / link / panel for these projects (landing carousel, /projects panels, Bio
   "Selected Work", /commercial reel) is removed before the page's own scripts read those
   lists, and their routes are dropped, so /project/... deep links fall back to the home page.
   The project pages themselves stay in index.html untouched.
   To bring a project back: delete its id from the list. To bring them all back: make it []. */
window.HIDDEN_PROJECTS = [
  // Local Remote
  "proj-sub",
  "proj-heysong",
  "proj-frometo",
  "proj-hippogarage",
  "proj-locallocalpark"
];

(function(){
  var hidden = window.HIDDEN_PROJECTS;
  if(!hidden.length) return;
  var paths = {
    "proj-sub":"/project/sub",
    "proj-heysong":"/project/heysong-sarsaparilla",
    "proj-frometo":"/project/frometo",
    "proj-hippogarage":"/project/hippo-garage",
    "proj-locallocalpark":"/project/local-local-park"
  };
  // Covers: remove the list item (or the panel itself) so lists close up and scripts never see them.
  // Skips the commercial page's hit area / "view project" link, which the reel script re-points.
  hidden.forEach(function(id){
    document.querySelectorAll('[data-nav="' + id + '"]').forEach(function(el){
      if(el.id === "ct-hit" || el.id === "ct-open") return;
      var li = el.parentNode && el.parentNode.tagName === "LI" ? el.parentNode : el;
      li.parentNode && li.parentNode.removeChild(li);
    });
  });
  // Deep links to a hidden project land on the home page instead.
  var p = location.pathname.replace(/\/$/, "");
  hidden.forEach(function(id){
    if(paths[id] && p === paths[id] && history.replaceState) history.replaceState(null, "", "/");
  });
})();
