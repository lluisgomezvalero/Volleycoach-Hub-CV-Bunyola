// The coach's perception may be entered after the player submission window closes.
export function coachRpeOpen(event,finished,staff){
 return !!(staff&&finished&&!/cancel|anulad|eliminad/i.test(event?.status||''));
}
export function coachRpeRecorded(rows,eventId,coachId){
 return rows.some(row=>row.event_id===eventId&&row.source==='coach'&&row.coach_profile_id===coachId&&row.score!=null&&row.score!==''&&Number.isFinite(Number(row.score)));
}
// Retain both legacy fields when presenting the single editable observation.
export function coachObservationText(row){
 const assessment=String(row?.assessment||'').trim(),notes=String(row?.continuity_notes||'').trim();
 return assessment&&notes&&assessment!==notes?assessment+'\n\n'+notes:assessment||notes;
}
export function coachObservationFields(value){
 return {assessment:String(value||'').trim(),continuity_notes:''};
}
export function allowedStatisticsView(view,staff){
 return view==='evolution'||(staff&&view==='distribution')?view:'matches';
}
