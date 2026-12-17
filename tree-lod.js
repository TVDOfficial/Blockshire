'use strict';
(function(root){
 const FOCAL_LENGTH=2*Math.tan(.73/2);
 // Use a real settled camera sample, not a snapped position 20 blocks away.
 const ANCHOR_DISTANCE=8, HEIGHT_STEP=32;
 function updateView(previous,eye,height){
  if(!Array.isArray(eye)||!eye.every(Number.isFinite)||!Number.isFinite(height)||height<=0)return previous;
  if(previous&&Math.hypot(eye[0]-previous.eye[0],eye[1]-previous.eye[1],eye[2]-previous.eye[2])<ANCHOR_DISTANCE&&Math.abs(height-previous.height)<HEIGHT_STEP)return previous;
  return {key:(previous?.key||0)+1,eye:[...eye],height}
 }
 function projectedSize(x,y,z,view){
  const d=Math.hypot(x-view.eye[0],y-view.eye[1],z-view.eye[2]);
  return 3.5*view.height/(FOCAL_LENGTH*Math.max(1,d))
 }
 function detail(px,previous){
  // Different thresholds coming and going keep a tree near a band edge stable.
  if(previous===2)return px>=88?2:px>=34?1:0;
  if(previous===1)return px>=112?2:px>=34?1:0;
  if(previous===0)return px>=112?2:px>=46?1:0;
  return px>=100?2:px>=40?1:0
 }
 const api={updateView,projectedSize,detail};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BlockshireTreeLOD=api;
})(globalThis);
