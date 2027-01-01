'use strict';
window.renderSportCenter=function(payload){
const decodeText=v=>String(v??'').replace(/&(amp|lt|gt|quot|#39|#96);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'\"','#39':"'",'#96':'`'}[k]));
// Orlando retired BRONZE 112 on 11 Nov. Project the view without deleting history.
function activeFantasyView(value, key='') {
  const retired=row=>[row?.codigo,row?.liga_codigo,row?.liga,typeof row==='string'?row:null]
    .some(code=>typeof code==='string'&&code.replace(/\s+/g,'').toUpperCase()==='BRONZE112');
  if(Array.isArray(value))return key==='guillotine_otros'?[]:value.filter(row=>!retired(row)).map(row=>activeFantasyView(row));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([name,item])=>[name,activeFantasyView(item,name)]));
  return value;
}
const D=activeFantasyView(payload);
// UTC and Chile offsets represent instants; never sort their ISO strings as text.
const timelineTime=event=>{
  if(!event.fecha_hora)return Infinity;
  const stamp=Date.parse(event.fecha_hora);
  return Number.isFinite(stamp)?stamp:Infinity;
};
const cronologiaOrdenada=[...D.cronologia].sort((a,b)=>{
  const timeA=timelineTime(a),timeB=timelineTime(b);
  return timeA!==timeB?timeA-timeB:(a.id<b.id?-1:a.id>b.id?1:0);
});
const cuponesPorCodigo=[...D.cupones].sort((a,b)=>Number(b.codigo.replace(/\D/g,''))-Number(a.codigo.replace(/\D/g,'')));
const money=c=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',minimumFractionDigits:c%100?2:0,maximumFractionDigits:2}).format(c/100);
const foreignMoney=(c,currency)=>`${currency} $${new Intl.NumberFormat('es-CL',{minimumFractionDigits:c%100?2:0,maximumFractionDigits:2}).format(c/100)}`;
const num=n=>n==null?'—':new Intl.NumberFormat('es-CL',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n??0);
const esc=v=>String(v??'');
const statusClass=s=>/RESUELTO_POR_ORLANDO|REVISAD[OA]_POR_ORLANDO/.test(s)?'closed':/PERD/i.test(s)?'lost':/GANAD|CASHOUT/i.test(s)?'win':'playing';
// A reached over/count condition is green even before financial settlement.
// Current leads, unders, yardage totals and other reversible conditions stay pending.
const conditionReached=p=>p?.estado==='PENDIENTE'&&!!p.corte&&(p.corte.condicion_alcanzada===true||(((/TD de pase/i.test(p.mercado||'')&&/más de|altas|over/i.test(p.seleccion||''))||(/TD en cualquier momento/i.test(p.mercado||'')&&!/\bno\b/i.test(p.seleccion||'')))&&Number.isFinite(p.corte.valor_actual)&&Number.isFinite(p.linea)&&p.corte.valor_actual>p.linea));
const displayLegState=p=>conditionReached(p)?'ACERTADA':p.estado;
const couponResult=c=>c.confirmacion_betano_pendiente?'PENDIENTE_CONFIRMACION_BETANO':(c.estado==='ACTIVO'&&c.piernas?.length&&c.piernas.every(p=>/ACERT|GANAD/i.test(displayLegState(p))))?'GANADO':c.resultado_deportivo||c.estado;
const visibleCouponState=c=>{const full=cuponesPorCodigo.find(x=>x.codigo===c.codigo);return full?couponResult(full):c.estado};
const doctorLegState=(c,s)=>{const full=cuponesPorCodigo.find(x=>x.codigo===c.codigo);const leg=full?.piernas.find(p=>p.seleccion===s.seleccion);return leg?displayLegState(leg):s.estado};
const statusLabel=s=>s==='PENDIENTE_CONFIRMACION_BETANO'?'PENDIENTE DE CONFIRMACIÓN BETANO':s==='RESUELTO_POR_ORLANDO'?'RESUELTO · REVISADO':/REVISAD[OA]_POR_ORLANDO/.test(s)?'REVISADO':s;
const legIcon=s=>/REVISAD[OA]_POR_ORLANDO/.test(s)?'☑️':s==='CASHOUT'?'💰':/ANULAD/i.test(s)?'⚪':/ACERT/i.test(s)?'🟢':/PERD/i.test(s)?'🔴':'🟡';
const sportIcon=s=>({NFL:'🏈',NCAA:'🏈',NCAAB:'🏀',F1:'🏎️',AUTOMOVILISMO:'🏎️',MLB:'⚾',NHL:'🏒',NBA:'🏀',WNBA:'🏀',FÚTBOL:'⚽',FUTBOL:'⚽',SOCCER:'⚽',TENIS:'🎾',TENNIS:'🎾',HÍPICA:'🏇',HIPICA:'🏇'}[String(s||'').toUpperCase()]||'🏅');
const playerIdentity=(position,number,team)=>position&&team?`${esc(position)}${number==null?'':` · #${esc(number)}`} · ${esc(team)}`:'';
const propIdentity=p=>playerIdentity(p.posicion_jugador,p.dorsal_jugador,p.equipo_jugador);
const cutClass=s=>/ACERTADA|SUPERADA|CUMPLIENDO/.test(s)?'cut-good':/PERDIDA|FALLANDO/.test(s)?'cut-bad':'cut-pending';
const cutLabel=c=>c?.corte?`<span class="leg-cut ${cutClass(c.estado_provisional)}"><b>${esc(c.corte.replaceAll('_',' '))} · ${esc(c.estado_provisional)}</b>${esc(c.detalle)}</span>`:'';
document.querySelector('#data-cut').textContent=decodeText(`Corte: ${D.meta.corte_label}`);
document.querySelector('#generated-at').textContent=decodeText(`Generado: ${D.meta.generado_label}`);

const PF=D.polla_futbol||{partidos:[],puntos_total:0,revisados:0,pendientes:0};
const poolMatch=m=>m?`<section class="timeline-block polla-match" data-polla-id="${esc(m.id)}"><h4>⚽ POLLA · ${esc(m.competicion)}</h4><div class="polla-results"><div><span>${m.estado==='PROPUESTA'||m.seleccion_registrada_confirmada===false?'Propuesta calculada':'Tu pronóstico'}</span><strong class="polla-prediction">${m.pronostico_local==null||m.pronostico_visitante==null?'Por definir':`${m.pronostico_local} – ${m.pronostico_visitante}`}</strong></div><div><span>Puntos</span><strong class="polla-points">${m.puntos==null?'Pendientes':m.puntos+' pts'}</strong></div>${m.estado==='REVISADO'?`<div><span>Resultado revisado</span><strong>${m.resultado_local} – ${m.resultado_visitante}</strong></div>`:''}</div>${m.fuentes_modelo?`<p class="muted">${esc(m.fuentes_modelo.casa)} · cuotas local / empate / visita: ${esc(m.fuentes_modelo.cuotas['1'])} / ${esc(m.fuentes_modelo.cuotas.X)} / ${esc(m.fuentes_modelo.cuotas['2'])} · muestra doméstica: ${esc(m.fuentes_modelo.muestra_local?.gf?.length??5)} de local + ${esc(m.fuentes_modelo.muestra_visita?.gf?.length??5)} de visita</p>`:''}${m.nota_fecha?`<p class="muted">${esc(m.nota_fecha)}</p>`:''}${m.estado==='RESUELTO_SIN_RESULTADO'?`<p class="muted">${esc(m.motivo)} · sin resultado final</p>`:m.puntos==null?`<p class="polla-pending">${esc(m.nota_estado||(m.pronostico_local==null?'Sin pronóstico guardado · proyección pendiente':'Pendiente · sin revisar'))}</p>`:`<p class="muted">${esc(m.motivo)}</p>`}</section>`:'';

const saldoBetanoCalculado=['CALCULADO','CALCULADO_DESDE_COMPROBANTES'].includes(D.resumen.saldo_betano_validacion);
const saldoCuponesPendiente=D.resumen.saldo_betano_validacion==='PENDIENTE_INCLUSION_CUPONES';
const saldoBetanoPosterior=D.resumen.saldo_betano_validacion==='CALCULADO_POSTERIOR_A_CONFIRMACION';
const saldoBetanoValido=Number.isFinite(D.resumen.saldo_betano_disponible_centavos)&&D.resumen.saldo_betano_disponible_centavos>=0;
const saldoBetanoConfirmado=['CONFIRMADO_POR_ORLANDO','BASE_REESTABLECIDA_POR_ORLANDO'].includes(D.resumen.saldo_betano_validacion)&&D.resumen.saldo_betano_confirmado_usuario_centavos===D.resumen.saldo_betano_disponible_centavos;
const saldoBetanoInformado=D.resumen.saldo_betano_validacion==='SALDO_INFORMADO_NO_CONCILIADO'&&D.resumen.saldo_betano_libro_al_observar_centavos===D.resumen.saldo_betano_disponible_centavos;
const saldoBetanoCerradoPorUsuario=D.resumen.saldo_betano_seguimiento_cerrado===true&&D.resumen.saldo_betano_cierre_por_usuario?.estado==='CERRADO_POR_CONFIRMACION_EXPRESA_DEL_DUENO';
const saldoBetanoReferenciaPendiente=!!D.resumen.saldo_betano_referencia&&D.resumen.saldo_betano_diferencia_centavos!==0&&!saldoBetanoCerradoPorUsuario;
const conciliacionActual=saldoBetanoCerradoPorUsuario||saldoCuponesPendiente?null:D.resumen.saldo_betano_conciliacion_actual;
const metrics=[
 [saldoCuponesPendiente||saldoBetanoPosterior||saldoBetanoConfirmado||saldoBetanoInformado||saldoBetanoCalculado?'Saldo disponible Betano':D.resumen.saldo_betano_estado?'Saldo Betano calculado':'Saldo disponible Betano',saldoCuponesPendiente?'Pendiente de confirmar':saldoBetanoInformado?money(D.resumen.saldo_betano_confirmado_usuario_centavos):saldoBetanoValido?money(D.resumen.saldo_betano_disponible_centavos):'Pendiente de confirmar',saldoCuponesPendiente?'Falta confirmar si las nuevas apuestas ya estaban descontadas':saldoBetanoPosterior?'Calculado: apuestas posteriores al último saldo confirmado':saldoBetanoInformado?'Informado por Orlando · conciliación pendiente':saldoBetanoValido?(saldoBetanoCalculado?'Calculado: movimientos desde el último saldo confirmado':saldoBetanoConfirmado?(saldoBetanoReferenciaPendiente?'Confirmado por Orlando · libro pendiente de conciliar':'Confirmado por Orlando'):D.resumen.saldo_betano_estado?'Pendiente de confirmación en Betano':'saldo base + depósitos − retiros − apuestas + cobros'):'los cupones nuevos prueban fondos posteriores no registrados'],
 ['Apuesta activa',money(D.resumen.apuesta_activa_centavos),`${D.resumen.cupones_activos} cupones activos${D.cupones.some(c=>c.apuesta_gratis_centavos)?` · ${money(D.cupones.reduce((n,c)=>n+(c.apuesta_gratis_centavos||0),0))} en apuestas gratis aparte`:""}`],
 ['Cobro potencial total',money(D.resumen.cobro_potencial_centavos),D.liquidaciones_pendientes?.length?'Provisional: liquidación por empate pendiente':'si aciertan los cupones vigentes'],
 ['Ganancia neta potencial',money(D.resumen.ganancia_neta_centavos),D.liquidaciones_pendientes?.length?'Provisional: liquidación por empate pendiente':'sobre el capital activo']];
if(conciliacionActual){
 if(!saldoBetanoPosterior) metrics[0]=['Saldo disponible Betano',money(conciliacionActual.informado_centavos),'Informado por ti · cálculo de este corte separado debajo'];
 metrics.push(['Saldo calculado de este corte',money(conciliacionActual.calculado_centavos),conciliacionActual.auditoria_sin_ajuste?`${money(conciliacionActual.base_anterior_centavos)} del corte confirmado + ${money(conciliacionActual.cobros_centavos)} cobrados − ${money(conciliacionActual.apuestas_centavos)} apostados${conciliacionActual.retiros_centavos ? ` − ${money(conciliacionActual.retiros_centavos)} retirados` : ""}`:`${money(conciliacionActual.base_anterior_centavos)} anteriores + ${money(conciliacionActual.depositos_centavos)} depositados + ${money(conciliacionActual.cobros_centavos)} cobrados`],['Diferencia de este corte',money(conciliacionActual.diferencia_centavos),conciliacionActual.diferencia_centavos===0?'Cuadrado con el saldo informado':(conciliacionActual.auditoria_sin_ajuste?'Saldo informado menos cálculo · causa pendiente, sin ajuste':'Saldo informado menos cálculo · pendiente de comprobar el cobro exacto; sin ajuste')]);
}
if(D.resumen.bono_gratis_disponible_centavos!=null)metrics.push(['Apuestas gratis por utilizar',money(D.resumen.bono_gratis_disponible_centavos),`${money(D.resumen.bono_gratis_otorgado_centavos)} otorgados − ${money(D.resumen.bono_gratis_utilizado_centavos)} utilizados · remanente calculado, separado del efectivo`]);
if((saldoBetanoInformado||saldoBetanoReferenciaPendiente)&&!saldoCuponesPendiente)metrics.push(
 ['Libro pendiente de conciliar',money(saldoBetanoReferenciaPendiente?D.resumen.saldo_betano_libro_calculado_centavos:D.resumen.saldo_betano_disponible_centavos),'Movimientos registrados · conciliación pendiente'],
 [conciliacionActual?.auditoria_sin_ajuste?'Diferencia total frente al libro':conciliacionActual?'Diferencia histórica del libro':'Diferencia pendiente',money(D.resumen.saldo_betano_diferencia_centavos),conciliacionActual?.auditoria_sin_ajuste?'Incluye diferencias históricas del libro; no sustituye la diferencia de este corte':conciliacionActual?'Anterior al corte del 8 de noviembre · separada de la diferencia actual':'Saldo informado menos saldo calculado · causa por verificar']);
if(D.resumen.plataforma_vigente==='Polla'){metrics.length=4;metrics[0]=['Saldo disponible Polla',money(D.resumen.saldo_polla_centavos),'Confirmado por Orlando'];}
const tc=D.corte_partido?.totales_corte;
if(tc?.saldo_consolidado_centavos!=null)metrics.splice(0,metrics.length,['Saldo',money(tc.saldo_consolidado_centavos),'Kalshi + Betano + Polla'],['Cupones activos',tc.cupones_activos,'Al corte'],['Apuesta activa',money(tc.apuesta_activa_centavos),'Al corte'],['Cobro potencial',money(tc.cobro_potencial_centavos),'Ganancia neta potencial '+money(tc.ganancia_neta_centavos)]);
if(tc?.plataforma==='Kalshi')metrics.splice(0,metrics.length,[tc.saldo_estado?.startsWith('Calculado')?'Saldo Kalshi calculado':'Saldo disponible Kalshi',money(tc.saldo_kalshi_centavos),'CLP'],['Cupones activos',tc.cupones_activos,'Kalshi'],['Apuesta activa',money(tc.apuesta_activa_centavos),'Kalshi'],['Cobro potencial',money(tc.cobro_potencial_centavos),'Ganancia neta potencial '+money(tc.ganancia_neta_centavos)]);
document.querySelector('#summary-cards').innerHTML=metrics.map(([a,b,c])=>`<article class="metric"><div class="label">${a}</div><div class="value">${b}</div><div class="sub">${c}</div></article>`).join('');
document.querySelector('#resumen .notice').innerHTML=saldoBetanoValido
 ?`<strong>Cálculo Betano:</strong> ${money(D.resumen.saldo_betano_base_centavos)} de saldo base + ${money(D.resumen.saldo_betano_depositos_centavos)} depositados − ${money(D.resumen.saldo_betano_retiros_centavos||0)} retirados − ${money(D.resumen.saldo_betano_debitos_centavos)} apostados + ${money(D.resumen.saldo_betano_abonos_centavos)} de cupones ganados confirmados ${D.resumen.saldo_betano_ajustes_centavos>=0?'+':'−'} ${money(Math.abs(D.resumen.saldo_betano_ajustes_centavos||0))} de ajustes confirmados = <strong>${money(D.resumen.saldo_betano_disponible_centavos)} disponibles</strong>.`
 :`<strong>Saldo Betano pendiente:</strong> los cupones nuevos suman apuestas posteriores al último saldo confirmado. No se muestra un saldo negativo ficticio; falta registrar el depósito o saldo más reciente.`;

if(saldoBetanoConfirmado) document.querySelector('#resumen .notice').textContent=D.resumen.saldo_betano_estado;
else if(D.resumen.saldo_betano_estado) document.querySelector('#resumen .notice').textContent=D.resumen.saldo_betano_estado;

if(D.resumen.plataforma_vigente==='Polla')document.querySelector('#resumen .notice').textContent='Polla · Los importes de N828 son estimados. Los totales suman los cupones activos, incluidos mercados opuestos.';
if(tc?.plataforma==='Kalshi')document.querySelector('#resumen .notice').textContent='Kalshi · '+tc.saldo_estado+' · Importes en pesos chilenos.';
const DS=D.estadisticas_doctor,totalDoctor=DS.total;
const signedMoney=c=>c>0?`+${money(c)}`:c<0?`-${money(-c)}`:money(0);
document.querySelector('#doctor-count').textContent=decodeText(`${totalDoctor.cupones} apuestas`);
document.querySelector('#doctor-summary').innerHTML=[
 ['Total apuestas',String(totalDoctor.cupones),`${totalDoctor.cupones_ganados} ganadas · ${totalDoctor.cupones_perdidos} perdidas · ${totalDoctor.cupones_pendientes} pendientes · ${totalDoctor.cupones_cashout} cash out · ${totalDoctor.cupones_anulados} anuladas · ${totalDoctor.cupones_revisados_sin_resultado} revisadas sin resultado`],
 ['Total apostado',money(totalDoctor.apostado_centavos),'dinero propio; apuestas gratis aparte: '+money(totalDoctor.apuesta_gratis_centavos)],
 ['Total cobrado',money(totalDoctor.cobrado_centavos),'retornos brutos y devoluciones liquidados'],
 ['Dinero ganado',money(totalDoctor.ganancia_liquidada_centavos),'ganancias netas de apuestas liquidadas con saldo positivo'],
 ['Dinero perdido',money(totalDoctor.perdida_liquidada_centavos),'pérdidas netas de apuestas liquidadas con saldo negativo'],
 ['Neto de apuestas',signedMoney(totalDoctor.resultado_apuestas_centavos),'cobrado menos apostado; incluye exposición pendiente'],
 ['Neto total',signedMoney(totalDoctor.resultado_total_centavos),'descuenta inversión inicial de '+money(totalDoctor.inversion_inicial_centavos)]
].map(([a,b,c])=>`<article class="metric doctor-metric"><div class="label">${a}</div><div class="value">${b}</div><div class="sub">${c}</div></article>`).join('');

const activeCoupons=cuponesPorCodigo.filter(c=>c.estado==='ACTIVO');
document.querySelector('#coupon-count').textContent=decodeText(`${activeCoupons.length} cupones`);
const C=D.ultimo_cierre;
const settlementAmount=c=>c==null?'Monto pendiente':(c>=0?'+':'')+money(c);
document.querySelector('#last-settlement').innerHTML=`<article class="last-settlement"><div><span>Último cierre</span><strong>${esc(C.evento)}</strong><small>${C.cashouts?`${C.cashouts} cash out cobrado`:`${C.ganados} ${C.ganados===1?'ganado':'ganados'} · ${C.perdidos} ${C.perdidos===1?'perdido':'perdidos'}`}</small></div><div class="settlement-total ${C.resultado_neto_centavos>=0?'positive':'negative'}"><span>Ganado / perdido</span><strong>${settlementAmount(C.resultado_neto_centavos)}</strong></div><div class="settlement-coupons">${C.cupones.map(c=>`<span class="${statusClass(c.estado)}"><b>${esc(c.codigo)}</b> ${settlementAmount(c.resultado_neto_centavos)}${c.apuesta_centavos!=null&&c.cobro_liquidado_centavos!=null?`<small>Apuesta ${c.apuesta_gratis_centavos?money(c.apuesta_gratis_centavos)+" gratis":money(c.apuesta_centavos)} · Cobro liquidado ${money(c.cobro_liquidado_centavos)} · Ganancia neta ${money(c.resultado_neto_centavos)}</small>`:""}${c.eventos_label?`<small>${esc(c.eventos_label)}</small>`:""}${c.piernas?.length?`<details><summary>Ver selecciones de ${esc(c.codigo)}</summary><p>Apuesta: ${c.apuesta_gratis_centavos?money(c.apuesta_gratis_centavos)+" gratis":money(c.apuesta_centavos)} · Cobro potencial: ${money(c.cobro_potencial_centavos)} · Ganancia neta potencial: ${money(c.ganancia_neta_potencial_centavos)}</p><ul>${c.piernas.map(p=>`<li>${legIcon(displayLegState(p))} ${esc(p.seleccion)} · ${esc(p.estado)}${cutLabel(conditionReached(p)?{...p.corte,estado_provisional:"ACERTADA",detalle:"Condición alcanzada; liquidación pendiente."}:p.corte)}</li>`).join('')}</ul></details>`:""}</span>`).join('')}</div></article>`;
document.querySelector('#coupon-list').innerHTML=activeCoupons.map(c=>`<article class="coupon ${c.doctor?'doctor-coupon':''}"><div class="coupon-head"><div><div class="code">${c.codigo}${c.doctor?` <span class="doctor-badge">🩺 ${esc(c.doctor.fuente_doctor)}${c.doctor.tipo_recomendacion==='ALTERNATIVA_ADAPTADA'?' · ALTERNATIVA ADAPTADA':''}</span>`:''}</div><div class="event">${c.evento_principal}</div></div><span class="status ${statusClass(couponResult(c))}">${esc(statusLabel(couponResult(c)))}</span></div><div class="money-row"><div class="money"><span>Apuesta</span><strong>${c.apuesta_gratis_centavos?`${money(c.apuesta_gratis_centavos)} gratis`:money(c.apuesta_centavos)}</strong></div><div class="money"><span>Cobro potencial</span><strong>${money(c.cobro_potencial_centavos)}</strong></div><div class="money"><span>Ganancia neta potencial</span><strong>${money(c.ganancia_neta_potencial_centavos)}</strong></div></div>${c.estado==='ACTIVO'?`<div class="settlement">${c.bono_potencial_centavos?`<span>Cobro base: <strong>${money(c.cobro_potencial_centavos-c.bono_potencial_centavos)}</strong></span><span>Bono incluido: <strong>${money(c.bono_potencial_centavos)}</strong></span>`:''}<span>Cash out visible: <strong>${c.cashout_centavos==null?'No informado':money(c.cashout_centavos)}</strong></span></div>`:`<div class="settlement"><span>Cobro liquidado: <strong>${money(c.cobro_liquidado_centavos||0)}</strong></span><span>Resultado neto: <strong>${money(c.resultado_neto_centavos)}</strong></span></div>`}${c.liquidacion_pendiente?`<p class="notice">${esc(c.liquidacion_pendiente)}</p>`:''}${c.piernas.length?`<ul class="legs">${c.piernas.map(p=>`<li class="leg"><span>${legIcon(displayLegState(p))}</span><span>${p.seleccion}<small>${propIdentity(p)?`${propIdentity(p)} · `:''}${p.mercado} · ${displayLegState(p)}</small>${cutLabel(conditionReached(p)?{...p.corte,estado_provisional:"ACERTADA",detalle:"Condición alcanzada; liquidación pendiente."}:p.corte)}</span></li>`).join('')}</ul>`:''}</article>`).join('');

// Receipt contents remain visible while their inclusion in the confirmed balance is unresolved.
if(D.cupones_pendientes_corte?.length){
 const pending=D.cupones_pendientes_corte;
 document.querySelector('#coupon-count').textContent=`${activeCoupons.length} conciliados + ${pending.length} recibidos por conciliar`;
 document.querySelector('#coupon-list').insertAdjacentHTML('afterend',`<section id="pending-receipts"><p class="notice">Dos cupones recibidos por ${money(pending.reduce((n,q)=>n+q.datos.apuesta_centavos,0))}. Falta determinar si sus apuestas ya estaban descontadas del saldo confirmado. Se muestran aparte de los totales conciliados para evitar duplicar el descuento.</p>${pending.map(q=>`<article class="coupon doctor-coupon"><div class="coupon-head"><strong>Comprobante ${esc(q.recibo)} · 🩺 Doctor</strong><span class="status">Corte pendiente</span></div><div class="money-row"><div class="money"><span>Apuesta</span><strong>${money(q.datos.apuesta_centavos)}</strong></div><div class="money"><span>Cobro potencial</span><strong>${money(q.datos.cobro_potencial_centavos)}</strong></div><div class="money"><span>Ganancia neta potencial</span><strong>${money(q.datos.cobro_potencial_centavos-q.datos.apuesta_centavos)}</strong></div></div><ul class="legs">${q.datos.piernas.map(p=>`<li class="leg"><span>🟡</span><span>${esc(p.seleccion)}<small>${esc(p.evento)} · ${esc(p.inicio_chile)}</small></span></li>`).join('')}</ul></article>`).join('')}</section>`);
}

document.querySelector('#future-count').textContent=decodeText(`${D.resumen_largo_plazo.cupones} apuestas registradas`);
document.querySelector('#future-summary').innerHTML=[
 ['Inversión total',D.resumen_largo_plazo.inversion_centavos],
 ['Retorno potencial',D.resumen_largo_plazo.retorno_potencial_centavos],
 ['Ganancia neta potencial',D.resumen_largo_plazo.ganancia_neta_potencial_centavos]
].map(([label,value])=>`<article class="future-metric"><span>${label}</span><strong>${money(value)}</strong></article>`).join('');
document.querySelector('#future-summary').insertAdjacentHTML('afterend',D.resumen_largo_plazo.retornos_pendientes?`<p class="notice"><strong>Survivor incluido en la inversión:</strong> su premio bruto se muestra convertido a CLP de forma referencial; el retorno neto y la ganancia total aún no lo incluyen porque falta la comisión real de PayPal.</p>`:'');
if (D.resumen_largo_plazo.nota_exclusividad) {
 document.querySelector('#future-summary').insertAdjacentHTML('afterend', `<p class="notice">${esc(D.resumen_largo_plazo.nota_exclusividad)}</p>`);
}
if(D.largo_plazo_corte){const futureNotice=document.querySelector('#largo-plazo .future-notice');futureNotice.id='future-cut-label';futureNotice.innerHTML=`<strong>${esc(D.largo_plazo_corte.label)}</strong><br>Verificado: ${esc(D.largo_plazo_corte.verificado_en)}<br>${esc(D.largo_plazo_corte.survivor)}`;}

document.querySelector('#future-list').innerHTML=D.apuestas_largo_plazo.map(c=>{
 const futureState=c.codigo==='L14'&&c.survivor?.vida_actual===4?c.survivor.estado:c.codigo==='L14'&&c.piernas.some(p=>p.avance_estado==='PENDIENTE_CONFIRMACION')?'PENDIENTE DE CONFIRMACIÓN':c.estado;
 const standardMoney=`<div class="money-row"><div class="money"><span>Inversión</span><strong>${money(c.inversion_centavos)}</strong></div><div class="money"><span>${c.estado==='PERDIDO'?'Cobro':'Retorno potencial'}</span><strong>${money(c.retorno_potencial_centavos)}</strong></div><div class="money"><span>${c.estado==='PERDIDO'?'Resultado neto':'Ganancia neta potencial'}</span><strong>${money(c.ganancia_neta_potencial_centavos)}</strong></div></div>`;
 const fxBackup=c.premio_clp_estimado_centavos?`${foreignMoney(c.premio_bruto_centavos,c.premio_moneda)} · ${num(c.tipo_cambio_clp_por_moneda)} CLP/${esc(c.premio_moneda)} · ${esc(c.tipo_cambio_fecha)}`:'';
 const pendingMoney=`<div class="money-row"><div class="money"><span>Inversión total</span><strong>${money(c.inversion_centavos)}</strong></div><div class="money"><span>${c.premio_actualizacion_pendiente?"Último pozo informado · actualización pendiente":"Premio bruto estimado"}</span><strong>${c.premio_clp_estimado_centavos?money(c.premio_clp_estimado_centavos):foreignMoney(c.premio_bruto_centavos,c.premio_moneda)}</strong>${fxBackup?`<small>${fxBackup}</small>`:''}</div><div class="money"><span>Premio neto</span><strong>Pendiente comisión</strong></div></div><div class="notice"><strong>Conversión referencial:</strong> ${esc(c.detalle_financiero)}${c.tipo_cambio_fuente?` Fuente: ${esc(c.tipo_cambio_fuente)}.`:''}</div>`;
 const payments=c.pagos.length?`<ul class="legs">${c.pagos.map(p=>`<li class="leg future-leg"><span>💳</span><span>${esc(p.referencia)}<small>${esc(p.descripcion)}</small></span><strong class="pick-progress">${money(p.monto_clp_centavos)}</strong></li>`).join('')}</ul>`:'';
 return `<article class="coupon future-coupon"><div class="coupon-head"><div><div class="code">${c.codigo}</div><div class="event">${c.titulo.replace(/Overs/g,"Altas").replace(/Unders/g,"Bajas")}</div></div><span class="status ${statusClass(futureState)}">${futureState}</span></div>${c.retorno_calculable?standardMoney:pendingMoney}${c.estado==='PERDIDO'&&c.detalle_financiero?`<p class="muted">${esc(c.detalle_financiero)}</p>`:''}<div class="future-meta"><span>${c.tipo}</span>${c.retorno_calculable?`<span>Cuota ${num(c.cuota)}</span>`:''}<span>Hito ${c.fecha_hito}</span></div>${c.verificacion_vigencia?`<p class="notice">${esc(c.verificacion_vigencia)}</p>`:""}${payments}<ul class="legs">${c.piernas.map(p=>`<li class="leg future-leg"><span>🟡</span><span>${p.seleccion}<small>${propIdentity(p)?`${propIdentity(p)} · `:''}${c.retorno_calculable?`Cuota ${num(p.cuota)}`:'Selección confirmada'}</small></span><strong class="pick-progress">${p.avance||'Pendiente de actualización'}</strong></li>`).join('')}</ul></article>`;
}).join('');

// Historical anti-spoiler mode scopes activity to the reviewed game; totals remain weekly.
const activityLabel=D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?` · sólo ${esc(D.fantasy_actividad_actual.partido)} · corte ${esc(D.fantasy_actividad_actual.hora_chile)} Chile`:D.fantasy_actividad_actual?` · estado ${esc(D.fantasy_actividad_actual.hora_chile)} Chile · toda la liga`:' · al corte revisado';
const liveCount=(code,side,fallback)=>D.fantasy_actividad_actual?.ligas.find(l=>l.codigo===code)?.[side]?.jugando??fallback;
const reviewedLineupWeek=Number(D.corte_partido?.evento?.match(/-W(\d+)-/)?.[1]??D.meta.semana_resultados??0);
const isPlayingNow=p=>p.semana>reviewedLineupWeek?false:D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?['FIN_Q1','FIN_Q2','FIN_Q3','EN_VIVO','EN_VIVO_HISTORICO'].includes(D.corte_partido?.corte)&&p.evento_nfl===D.fantasy_actividad_actual.evento&&!p.partido_finalizado&&p.estado==='TITULAR'&&!['INACTIVO','BYE','NO_JUGO','FUERA_POR_LESION','EXPULSADO'].includes(p.estado_participacion):p.semana&&p.semana>(D.meta.semana_resultados||0)?!!p.jugando_ahora:D.fantasy_actividad_actual?.estados_equipos[p.equipo_nfl]!==undefined
  ?D.fantasy_actividad_actual.estados_equipos[p.equipo_nfl]==='in'&&p.estado==='TITULAR'&&!['INACTIVO','NO_JUGO','FUERA_POR_LESION','EXPULSADO'].includes(p.estado_participacion)
  :p.jugando_ahora;
document.querySelector('#fantasy-list').innerHTML=D.fantasy.map(l=>`<article class="league"><div><div class="league-name">${l.codigo}</div><div class="league-format">${l.formato}</div><span class="status ${statusClass(l.estado_semana)}">${l.estado_semana}</span></div><div class="score"><div class="score-block"><span>🟢 TÚ</span><strong>${num(l.marcador_propio)}</strong></div><div class="versus">${l.marcador_rival==null?'—':'VS'}</div><div class="score-block"><span>🔴 ${l.rival||'SIN RIVAL H2H'}</span><strong>${l.marcador_rival==null?'—':num(l.marcador_rival)}</strong></div></div><div class="league-copy"><p><strong>${l.condicion_resultado}</strong></p><p class="muted">${l.nota_clasificacion}</p><p class="muted">${l.posibilidad_aumentar}</p><p class="live-count"><strong>JUGANDO AHORA${D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?' EN ESTE PARTIDO':''}:</strong> 🟢 ${liveCount(l.codigo,"propio",l.jugando_ahora_propio)}${l.marcador_rival==null?' · sin rival H2H':` vs 🔴 ${liveCount(l.codigo,"rival",l.jugando_ahora_rival)}`}${activityLabel}</p></div></article>`).join('');

const officialRosters=Object.entries(D)
  .filter(([key,value])=>/^rosters_actuales_semana\d+$/.test(key)&&Number.isInteger(value?.semana))
  .map(([,value])=>value)
  .sort((a,b)=>b.semana-a.semana)[0];
const lineupIsPlanning=officialRosters?.semana>reviewedLineupWeek;
const lineupActivityLabel=lineupIsPlanning?` · previa Semana ${officialRosters.semana}`:D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?activityLabel:officialRosters?.semana>(D.meta.semana_resultados||0)&&D.corte_partido?.corte==='PREVIA'?` · previa Semana ${officialRosters.semana}`:activityLabel;
const ownRosters=officialRosters?.propios||D.alineaciones_propuestas;
const rivalByLeague=Object.fromEntries((officialRosters?.rivales||D.rivales_probables).map(l=>[l.codigo,l]));
if(officialRosters)document.querySelector('#lineup-comparisons').insertAdjacentHTML('beforebegin',`<p class="official-roster-cut"><strong>${officialRosters[`confirmada_semana${officialRosters.semana}`]===false?'Plantillas actuales · base preliminar':'Plantillas oficiales'} · Semana ${officialRosters.semana} · ${esc(officialRosters.corte)}</strong><br>${esc(officialRosters.fuente)} Los puestos vacíos figuran expresamente; las formaciones pueden cambiar antes del kickoff.</p>`);
const rosterChanges=team=>{
  if(!team?.cambios)return '';
  const rows=[['Altas','altas'],['Bajas','bajas'],['Entran de titular','entran'],['Salen de titular','salen']]
    .filter(([,k])=>team.cambios[k]?.length)
    .map(([label,k])=>'<div><b>'+label+'</b> · '+team.cambios[k].map(esc).join(', ')+'</div>');
  return '<div class="rule-note"><strong>'+esc(team.nombre_equipo)+' · cambios desde S16</strong>'+(rows.join('')||'<div>Sin cambios de plantilla ni de titulares.</div>')+'</div>';
};
const projectionTotal=t=>{const value=Object.prototype.hasOwnProperty.call(t,'proyeccion_total')?t.proyeccion_total:t.proyeccion;if(value!=null)return num(value);const names=t.proyecciones_pendientes||[];return names.length&&t.proyeccion_subtotal!=null?`${num(t.proyeccion_subtotal)} + ${names.map(esc).join(', ')} pendiente`:'pendiente';};
const rosterProjection=t=>{
 const value=t.proyeccion_plantilla_total;
 if(value!=null)return num(value);
 if(t.proyeccion_plantilla_subtotal==null)return null;
 const pending=t.proyecciones_plantilla_pendientes||[];
 return num(t.proyeccion_plantilla_subtotal) + ' · pendiente ' + pending.map(esc).join(', ');
};
const projected=p=>p.puntos_proyectados==null?'pendiente':`${num(p.puntos_proyectados)} pts`;
const scoreNow=p=>p.puntos_actuales==null?'pendiente':`${num(p.puntos_actuales)} pts`;
const participation=p=>p.estado_participacion==='EXPULSADO'?'EXPULSADO':p.estado_participacion==='BYE'?'DESCANSO':p.estado_participacion==='FUERA_POR_LESION'?'SALIÓ LESIONADO EN Q1':p.estado_participacion==='INACTIVO'?'INACTIVO':isPlayingNow(p)?'EN JUEGO · '+(D.fantasy_actividad_actual?.hora_chile||'CORTE REVISADO'):p.estado_participacion==='NO_JUGO'?'no jugó':p.partido_finalizado?'final':p.corte_revisado?esc(p.corte_revisado.replaceAll('_',' ').toLowerCase()):p.estado==='TITULAR'?'por jugar':p.estado.toLowerCase();
const starterCard=p=>`<div class="starter ${/CONDICIONAL|CAMBIO PROBABLE/.test(p.estado)?'conditional':''}"><span class="starter-slot">${p.slot}</span><span><strong>${p.nombre} <b class="player-projection">${scoreNow(p)} (${projected(p)})</b></strong><small>${p.posicion}${p.dorsal==null?' #—':` #${p.dorsal}`} · ${p.equipo_nfl} · ${p.rival_semana}${p.lesion_espn&&p.lesion_espn!=="ACTIVE"?` · ${esc(p.lesion_espn)}`:""}</small>${p.semana>=11?`<small class="projection-origin">${esc(p.proyeccion_nota)}</small>${p.alerta_lesion?`<small>${esc(p.alerta_lesion)}</small>`:""}`:""}</span><em>${participation(p)}</em></div>`;
const reserveCard=p=>`<div class="reserve ${p.estado==='IR'||p.estado==='BAJA PROBABLE'?'reserve-alert':''}"><span><strong>${p.nombre} <b class="player-projection">${p.puntos_actuales==null?'':scoreNow(p)+' · '}Proy. ${projected(p)}</b></strong><small>${p.posicion}${p.dorsal==null?' #—':` #${p.dorsal}`} · ${p.equipo_nfl} · ${p.rival_semana}${p.lesion_espn&&p.lesion_espn!=="ACTIVE"?` · ${esc(p.lesion_espn)}`:""}</small>${p.semana>=11?`<small class="projection-origin">${esc(p.proyeccion_nota)}</small>`:""}</span><em>${p.estado==='IR'||p.slot_dataforce==='IR'||p.slot==='IR'?'IR':'BANCA'}</em></div>`;
document.querySelector('#lineup-comparisons').innerHTML=ownRosters.map(own=>{const rival=rivalByLeague[own.codigo];const side=(title,subtitle,status,actual,projection,starters,bench,criterion,alert,expected=starters.length,vacancies=[],rosterTotal=null)=>`<section class="matchup-team"><div class="team-head"><div><h3>${title}</h3><span>${subtitle}</span></div><div class="team-summary"><span>Actual · proyección titulares</span><strong>${actual} · ${projection}</strong></div></div><span class="status playing team-status">${status}</span>${lineupIsPlanning?`<p class="rule-note">${starters.length}/${expected} puestos cubiertos · ${vacancies.length} vacíos · puntos pendientes de revisión</p>`:`<p class="rule-note">TITULARES POR JUGAR: ${starters.filter(p=>(D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?!p.partido_finalizado&&(!D.corte_partido?.conteo_grupos_disjuntos||!isPlayingNow(p)):!p.partido_revisado&&!isPlayingNow(p))&&!['BYE','INACTIVO','NO_JUGO','FUERA_POR_LESION','EXPULSADO'].includes(p.estado_participacion)).length}/${expected} · JUGANDO AHORA${D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?' EN ESTE PARTIDO':''}: ${starters.filter(isPlayingNow).length}/${expected}${lineupActivityLabel}</p>`}<h4>Titulares</h4>${vacancies.length?`<p class="empty-roster">Puestos vacíos: ${vacancies.map(esc).join(" · ")}</p>`:""}${starters.length?`<div class="starter-list">${starters.map(starterCard).join('')}</div>`:'<p class="empty-roster">Sin jugadores · no existe rival H2H</p>'}<h4>Banca e IR</h4>${rosterTotal!==null?'<p class="rule-note roster-projection"><strong>Plantilla activa proyectada</strong> · '+rosterTotal+' pts</p>':''}${bench.length?`<div class="reserve-list">${bench.map(reserveCard).join('')}</div>`:'<p class="empty-roster">Sin banca rival</p>'}<div class="lineup-reason"><p><strong>Criterio:</strong> ${criterion}</p><p><strong>Alerta:</strong> ${alert}</p></div></section>`;const ownActual=num(own.puntos_actuales_total),ownProjection=projectionTotal(own);const rivalActual=rival?.titulares.length?num(rival.puntos_actuales_total):'—',rivalProjection=rival?.titulares.length?projectionTotal(rival):'—';return `<article class="matchup-card"><div class="matchup-title"><div><div class="league-name">${own.codigo}</div><div class="league-format">Semana ${own.semana} · puntos del corte (proyección Semana ${own.semana})</div></div><div class="projection-score"><span>🟢 TÚ <strong>${ownActual} (${ownProjection})</strong></span>${rival?`<i>VS</i><span>🔴 ${esc(rival.nombre_equipo||rival.rival||'SIN RIVAL H2H')} <strong>${rivalActual} (${rivalProjection})</strong></span>`:`<span>${own.estado==='Toilet Bowl'?'Toilet Bowl':'All-play · 12 equipos'}</span>`}</div></div>${rosterChanges(own)}${rosterChanges(rival)}<div class="matchup-columns">${side('🟢 TÚ','Team Orlando',own.estado,ownActual,ownProjection,own.titulares,own.banca,own.criterio,own.alerta,own.titulares_esperados??own.titulares.length,own.puestos_vacios||[],rosterProjection(own))}${rival?side(`🔴 ${rival.nombre_equipo||rival.rival||'SIN RIVAL H2H'}`,rival.rival?'Rival directo':'Formato Guillotine',rival.estado,rivalActual,rivalProjection,rival.titulares,rival.banca,rival.criterio,rival.alerta,rival.titulares_esperados??rival.titulares.length,rival.puestos_vacios||[],rosterProjection(rival)):'<section class="matchup-team"><p>Sin rival directo esta semana. Consulta los demás equipos de esta liga en Plantillas y proyecciones.</p></section>'}</div></article>`}).join('');

if (officialRosters?.participantes?.length) {
  const renderOtherPlayers=players=>players.map(p=>{
    const show=officialRosters.semana>=reviewedLineupWeek;
    const note=p.tipo_referencia==='promedio'?p.proyeccion_nota:(p.puntos_proyectados==null?p.proyeccion_nota:'');
    const status={OUT:'Fuera',INJURY_RESERVE:'Reserva por lesión',QUESTIONABLE:'En duda',DOUBTFUL:'Dudoso'}[p.lesion_espn]||p.lesion_espn;
    const value=p.puntos_proyectados==null?'':esc(projected(p));
    return '<li>'+['<strong>'+esc(p.nombre)+'</strong>',esc(p.slot),esc(p.equipo_nfl||''),show&&value,show&&note&&esc(note),show&&status&&status!=='ACTIVE'&&esc(status)].filter(Boolean).join(' · ')+'</li>';
  }).join('');
  const external=officialRosters.semana===17?officialRosters.externos_quad5||[]:[];
  const groups=officialRosters.participantes.map(g=>g.codigo==='SILVER 142'&&external.length?{...g,equipos:[...external,...g.equipos]}:g);
  const panel=document.createElement('details');
  panel.id='fantasy-other-rosters';
  panel.className='matchup-card';
  panel.innerHTML='<summary>Plantillas y proyecciones de los demás equipos</summary>';
  panel.addEventListener('toggle',()=>{
    if(!panel.open || panel.querySelector('section'))return;
    if(external.length)panel.insertAdjacentHTML('beforeend','<p class="rule-note">Proyecciones S17 de los titulares. Los totales con promedio incluyen la media histórica del jugador sin proyección semanal, incluso si está lesionado. Banca e IR quedan fuera de la suma.</p>');
    panel.insertAdjacentHTML('beforeend',groups.map(league=>`<section class="matchup-team"><h3>${esc(league.codigo)}</h3>${league.equipos.map(t=>`<details class="guillotine-current-team"><summary>${esc(t.nombre_equipo)} · ${t.titulares.length}/${t.titulares_esperados} titulares${officialRosters.semana>=reviewedLineupWeek?` · ${projectionTotal(t)} pts`:''}${t.incluye_medias?' · con promedio':''}${t.puesto_base?' · QUAD5':''}</summary>${t.puesto_base?`<p class="rule-note">S17 · ${esc(t.fuente)} · ${t.liga_origen?esc(t.liga_origen):'Liga de origen por confirmar'} · Proyección ESPN ajustada a PPR. La alineación puede cambiar.</p>`:''}${rosterChanges(t)}${t.puestos_vacios.length?`<p>Puestos vacíos: ${t.puestos_vacios.map(esc).join(', ')}</p>`:''}<h4>Titulares</h4><ul>${renderOtherPlayers(t.titulares)}</ul><h4>Banca e IR</h4><ul>${renderOtherPlayers(t.banca)}</ul></details>`).join('')}</section>`).join(''));
  });
  document.querySelector('#lineup-comparisons').append(panel);
}


document.querySelector('#waiver-proposals').innerHTML=D.waivers_propuestos.map(l=>`<article class="waiver-card"><div class="lineup-head"><div><div class="league-name">${l.codigo}</div><div class="league-format">${esc(l.estado||(l.movimientos.length?'Pool verificado':'Sin compra recomendada'))}</div></div><span class="status ${l.movimientos.length?'playing':'active'}">${esc(l.estado||(l.movimientos.length?`${l.movimientos.length} OBJETIVOS`:'MANTENER'))}</span></div>${l.movimientos.length?`<div class="waiver-list">${l.movimientos.map(m=>`<div class="waiver-move"><div class="waiver-rank">${m.prioridad}</div><div><strong>${m.jugador}</strong><small>${playerIdentity(m.posicion,m.dorsal,m.equipo_nfl)} · ${m.tipo}</small><p>${m.motivo}</p><div class="waiver-action"><span>Bid <b>$${m.bid_faab}</b></span><span>Cortar <b>${m.cortar}</b></span></div></div><em>${m.recomendacion}</em></div>`).join('')}</div>`:`<p class="no-move">${esc(l.nota||'Sin propuesta nueva registrada.')}</p>`}</article>`).join('');

// Current S10 standings start from the independently verified S9 closure.
const standingsGrid=(t,history=false)=>{const consolacion=t.modo_tabla==='SEMANA_14_CONSOLACION',vp=t.codigo==='COPPER 142',h2h=t.filas.some(x=>x.victorias!=null),hasDiv=t.filas.some(x=>x.division);return `<div class="table-scroll"><table class="${history?'closed-s9-table':'opening-s10-table'}"><thead><tr><th>#</th>${hasDiv?'<th>Div.</th>':''}<th>Equipo</th>${h2h?'<th>Réc.</th>':''}${vp?`<th>VP ganados S${t.semana}</th><th>VP totales</th>`:''}<th>Puntos S${t.semana}</th><th>${consolacion?'Acumulado oficial S12':'Acumulado'+(history||!t.provisional?' al cierre S'+t.semana:' al corte')}</th></tr></thead><tbody>${t.filas.map(x=>`<tr class="${x.es_propio?'mine-row':x.es_rival_actual?'rival-row':''}" data-team-number="${esc(x.team_number)}"><td>${x.posicion??'—'}</td>${hasDiv?`<td>${esc(x.division.replace('División ','D'))}</td>`:''}<td>${x.es_propio||x.es_rival_actual?'<strong>':''}${esc(x.equipo)}${x.es_propio||x.es_rival_actual?'</strong>':''}${x.es_propio?'<span class="standings-team-label">TÚ</span>':x.es_rival_actual?'<span class="standings-team-label">RIVAL S${t.semana_rival||t.semana}</span>':''}${x.grupo?`<small>${esc(x.grupo)}</small>`:!history&&x.nota?`<small>${esc(x.nota)}</small>`:''}</td>${h2h?`<td>${x.victorias}-${x.derrotas}${x.empates?`-${x.empates}`:''}</td>`:''}${vp?`<td>${x.vp_semana??0}</td><td>${x.vp??'—'}</td>`:''}<td>${num(x.puntos_semana)} <b>(${x.jugadores_por_jugar??0}/${x.jugadores_total??0} pendientes)</b></td><td>${num(x.puntos)}</td></tr>`).join('')}</tbody></table></div>`};
document.querySelector('#standings-list').innerHTML=D.posiciones.map(t=>{const closed=D.posiciones_semana9_archivo?.find(x=>x.codigo===t.codigo);return `<article class="standings" data-league="${esc(t.codigo)}"><h3>${esc(t.codigo)} · SEMANA ${t.semana} · ${t.previa?'INICIO · TODOS PENDIENTES':t.provisional?'PROVISIONAL · SI CERRARA AL CORTE':'CIERRE OFICIAL'}</h3><p class="rule-note standings-opening-note">${esc(t.nota||'')}${t.rival_semana_actual?` Rival de la semana ${t.semana_rival||t.semana}: <strong>${esc(t.rival_semana_actual)}</strong>.`:''}</p>${standingsGrid(t)}${closed?`<details class="standings-s9-history"><summary>Ver cierre de Semana 9 · ${esc(t.codigo)}</summary><h4>SEMANA 9 CERRADA · TODOS FINALIZADOS</h4><p>Datos finales de la Semana 9.</p>${standingsGrid(closed,true)}</details>`:''}</article>`}).join('');
document.querySelectorAll('.standings h3').forEach((h,i)=>{const q=D.clasificacion_fantasy?.[i];if(!q)return;h.insertAdjacentHTML('afterend',`<section class="rule-note qualification-note" aria-label="Clasificación ${esc(q.codigo)}"><h4>Clasificación · ${esc(q.corte)}</h4><p><strong>${esc(q.estado)}</strong></p><p><b>Reglas:</b> ${q.reglas.map(esc).join(' ')}</p><p><b>Foco:</b> ${esc(q.foco)}</p><p>${esc(q.comparacion)}</p>${q.cupos.length?`<details><summary>Los seis cupos si cerrara hoy</summary><ol>${q.cupos.map(r=>`<li>#${r.semilla} · ${esc(r.equipo)} · ${esc(r.via)} · ${esc(r.record)} · ${num(r.puntos)} puntos</li>`).join('')}</ol></details>`:''}<p><small>${esc(q.advertencia)}</small></p><a href="${esc(q.fuente)}" target="_blank" rel="noopener noreferrer">Reglamento oficial DataForce</a></section>`)});

// Every saved H2H at the same reviewed cut; this section does not alter lineups.
const currentDuels=D['duelos_semana'+D.meta.semana_resultados] || D.duelos_semana10 || D.duelos_semana9 || D.duelos_semana8;
if(currentDuels)document.querySelectorAll('#standings-list .standings').forEach((article,i)=>{
 const league=currentDuels.find(l=>l.codigo===D.posiciones[i].codigo);
 if(!league)return;
 article.querySelector('h3').insertAdjacentHTML('afterend',`<section class="rule-note all-matchups"><h4>${league.codigo==='SILVER 142'?'Contender Bowl':'Los seis duelos'} · Semana ${league.semana} al corte</h4><p>Entre paréntesis: titulares que faltan por jugar.</p><ul>${league.partidos.map(p=>`<li class="weekly-duel"><strong>${esc(p.equipo_a)} ${num(p.puntos_a)} (${p.por_jugar_a}) — ${num(p.puntos_b)} (${p.por_jugar_b}) ${esc(p.equipo_b)}</strong></li>`).join('')}</ul></section>`);
});

const toiletTables = D.toilet_bowl || [];
if (toiletTables.length) {
  const panel = document.createElement('section');
  panel.id = 'toilet-bowl-standings';
  panel.setAttribute('aria-label', 'Tablas del Toilet Bowl');
  panel.innerHTML = toiletTables.map(t => {
    if (t.codigo === 'SILVER 142' && t.grupo) {
      const own = t.filas.find(row => row.es_propio);
      const rank = value => value == null ? '—' : String(Number(value));
      const sorted = [...t.filas].sort((a,b) => (a.posicion ?? Infinity) - (b.posicion ?? Infinity) || a.equipo.localeCompare(b.equipo));
      const rows = sorted.map(row => `<tr class="${row.es_propio ? 'mine-row' : ''}"><td>${rank(row.posicion)}</td><td>${esc(row.equipo)}</td><td>${rank(row.posicion_semana)}</td><td>${num(row.puntos_semana)}</td><td>${num(row.base)}</td><td>${num(row.puntos)}</td></tr>`).join('');
      return `<article class="standings" data-toilet-league="${esc(t.codigo)}"><h3>Toilet Bowl · ${esc(t.codigo)} · ${esc(t.grupo)}</h3><p><strong>Team Orlando · ${rank(own?.posicion)}.º de ${rank(t.completa?t.total_equipos:t.filas.length)}${t.completa?"":" verificados (parcial)"} · ${num(own?.puntos)} puntos</strong></p><p class="rule-note">Semanas ${rank(t.desde)}–${rank(t.hasta)} · ${rank(t.hasta-t.semana)} por jugar. ${esc(t.nota)}</p><div class="table-scroll"><table class="opening-s10-table"><thead><tr><th>Puesto global provisional</th><th>Equipo</th><th>Puesto S${rank(t.semana)}</th><th>Puntos S${rank(t.semana)}</th><th>Base anterior</th><th>Acumulado</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
    }
    const previous = t.desde < t.semana;
    const rows = t.filas.map(x => `<tr class="${x.es_propio ? 'mine-row' : ''}"><td>${num(x.posicion)}</td><td>${esc(x.equipo)}${x.es_propio ? ' · Tú' : ''}</td><td>${num(x.posicion_semana)}</td><td>${num(x.puntos_semana)}</td>${previous ? `<td>${num(x.base)}</td>` : ''}<td>${num(x.puntos)}</td></tr>`).join('');
    return `<article class="standings" data-toilet-league="${esc(t.codigo)}"><h3>Toilet Bowl · ${esc(t.codigo)}</h3><p class="rule-note">Semanas ${num(t.desde)}–${num(t.hasta)} · ${t.filas.length} equipos · provisional · ${esc(t.corte||D.meta.corte_label)}. ${esc(t.nota)}</p><div class="table-scroll"><table class="opening-s10-table"><thead><tr><th>Puesto acumulado</th><th>Equipo</th><th>Puesto S${num(t.semana)}</th><th>Puntos S${num(t.semana)}</th>${previous ? `<th>Base anterior</th>` : ''}<th>Puntos Toilet Bowl</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
  }).join('');
  document.querySelector('#standings-list').prepend(panel);
}

// Final S9 summary is separate from S10 pregame points and historical replay cuts.
if(D.resumen_cierre_semana9?.cerrada&&!D.resumen_cierre_semana10?.cerrada){
 const closed=D.resumen_cierre_semana9;
 document.querySelector('#standings-list').insertAdjacentHTML('afterbegin',`<article id="reviewed-week9-points" class="standings-closed-summary"><h3>SEMANA 9 CERRADA</h3><p class="rule-note">Resultados finales de tus cuatro ligas. ${D.corte_partido?.semana===10&&D.corte_partido.corte!=='PREVIA'?'Las tablas de Semana 10 suman sólo el corte revisado. Los resultados finales de Semana 9 se conservan debajo.':'Las tablas de inicio de Semana 10 mantienen estos acumulados y todos los jugadores pendientes.'} <b>Azul: tú. Ámbar: tu rival S10.</b></p><div class="table-scroll"><table><thead><tr><th>Liga</th><th>Tú · final S9</th><th>Rival S9 · final</th><th>Récord / VP al cierre</th><th>Rival S10</th></tr></thead><tbody>${closed.ligas.map(l=>`<tr><td>${esc(l.codigo)}</td><td><strong>${num(l.propio)}</strong></td><td>${esc(l.rival_semana9)} · ${num(l.rival)}</td><td>${l.vp!=null?`${l.vp} VP (${l.vp_semana} ganados S9)`:esc(l.record)}</td><td><strong>${esc(l.rival_semana10)}</strong></td></tr>`).join('')}</tbody></table></div></article>`);
}

const gameCut=c=>c&&c.corte==='APLAZADO'?`<div class="game-cut"><span>APLAZADO</span><strong>Partido aplazado</strong><small>Sin resultado final · nueva fecha por confirmar</small></div>`:c?`<div class="game-cut"><span>${esc(c.corte.replaceAll('_',' '))}</span><strong>${esc(c.local)} ${c.puntos_local}–${c.puntos_visitante} ${esc(c.visitante)}</strong><small>${c.corte==='PREVIA'?'Antes del inicio · sin puntos disputados':c.corte==='FINAL'?'Resultado final':'Corte exacto · resultados provisionales'}</small></div>`:'';
const playerCut=p=>p.corte?`<span class="player-cut"><b>${num(p.corte.puntos_ppr_provisionales)} pts reales</b> · proy. ${projected(p)}${p.corte.recepciones!=null?` · ${p.corte.recepciones} rec, ${p.corte.yardas_recepcion} yd${p.corte.recepcion_td?`, ${p.corte.recepcion_td} TD`:''}`:''}</span>`:'';
const matchCutTotals=cut=>{
  const t=cut.totales_corte;
  if(!t)return '';
  return (cut.survivor_avance?'<p class="notice"><strong>'+esc(cut.survivor_avance)+'</strong></p>':'') + `<p><strong>${t.plataforma==='Kalshi'?'Saldo '+(t.saldo_estado?.startsWith('Calculado')?'Kalshi calculado':'disponible Kalshi')+' · '+money(t.saldo_kalshi_centavos):t.saldo_consolidado_centavos!=null?'Saldo · '+money(t.saldo_consolidado_centavos)+' (Kalshi + Betano + Polla)':t.plataforma==='Polla'?'Saldo disponible Polla · '+money(t.saldo_polla_centavos):'Saldo Betano calculado al corte · '+money(t.saldo_betano_centavos)}</strong><br>${t.cupones_activos} cupones activos · Apuesta activa ${money(t.apuesta_activa_centavos)} · Cobro potencial ${money(t.cobro_potencial_centavos)} · Ganancia neta potencial ${money(t.ganancia_neta_centavos)}</p>`;
};
const historicalRank=league=>{
  const rank=league.puesto_por_puntos;
  if(!rank)return '';
  const vp=league.vp;
  const week=rank.empate?' compartido':'';
  return `<p class="rule-note">Puesto por puntos · Semana ${rank.semana}.º/${rank.equipos}${week} (${num(rank.puntos_semana)}) · Acumulado ${rank.temporada}.º/${rank.equipos} (${num(rank.acumulado)})</p>${vp?`<p class="rule-note">VP · ${vp.semana} en la semana (${vp.h2h} H2H + ${vp.puntaje} por puntos) · ${vp.acumulados} acumulados</p>`:''}`;
};
const pregameLeagues=c=>{const matchCut=c.corte_fantasy??D.corte_partido;return matchCut?.historica&&matchCut.evento===c.id?`<section class="pregame-leagues"><h4>${matchCut.corte==='MIXTO'?'Rams y Dolphins FINAL · Chiefs–Broncos FIN Q3':matchCut.corte==='EN_VIVO'?'EN VIVO':matchCut.corte==='PREVIA'?'PREVIA guardada':matchCut.corte==='FINAL'?'FINAL':matchCut.corte==='FIN_Q3'?'FIN DEL TERCER CUARTO':matchCut.corte==='FIN_Q2'?'FIN DEL SEGUNDO CUARTO':'FIN DEL PRIMER CUARTO'}${matchCut.corte==='MIXTO'?'':` · ${esc(matchCut.hora_chile)} Chile · inicio ${esc(matchCut.inicio_chile)}`}</h4>${matchCut.corte==='PREVIA'&&matchCut.previa_inactivos_fuentes?`<div class="rule-note"><p>QB titulares · ${esc(matchCut.previa_qb.NE)} (NE) · ${esc(matchCut.previa_qb.MIN)} (MIN).</p><p>NE inactivos · ${matchCut.inactivos.NE.map(esc).join(', ')}.</p><p>MIN inactivos · ${matchCut.inactivos.MIN.map(esc).join(', ')}. ${esc(matchCut.previa_qb_emergencia.MIN)} queda como QB de emergencia.</p><p>Regresos · ${matchCut.previa_regresos.map(esc).join(', ')}.</p><p><a href="${esc(matchCut.previa_inactivos_fuentes.NE)}">Parte Patriots</a> · <a href="${esc(matchCut.previa_inactivos_fuentes.MIN)}">Parte Vikings</a></p></div>`:''}${D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?'<p class="rule-note">TOTAL: puntos semanales de partidos revisados. Por jugar: titulares de otros encuentros pendientes. Las cifras corresponden únicamente al corte indicado.</p>':''}${matchCut.ligas.map(l=>`<article><h4>${esc(l.codigo)}</h4><div class="timeline-columns">${(l.rival?.total_titulares?['propio','rival']:['propio']).map(side=>{const t=l[side];return `<section class="timeline-block ${side==='propio'?'own':'rival'}"><h4>${side==='propio'?'🟢 TÚ':`🔴 RIVAL · ${esc(t.nombre||'Sin rival H2H')}`}</h4>${t.jugadores.length?`<ul class="timeline-players">${t.jugadores.map(p=>`<li>${esc(p.nombre)}: ${num(p.puntos_actuales)} (${p.puntos_proyectados==null?'original pendiente':num(p.puntos_proyectados)})<small>${playerIdentity(p.posicion,p.dorsal,p.equipo_nfl)}${p.estado_participacion==='EXPULSADO'?' · EXPULSADO':p.estado_participacion==='FUERA_POR_LESION'?' · SALIÓ LESIONADO EN Q1':p.estado_participacion==='INACTIVO'?' · INACTIVO':''}</small></li>`).join('')}</ul>`:`<p>Sin jugadores${t.total_titulares?' en este partido':' · no existe rival H2H'}</p>`}${t.puntos_partido==null?'':`<p>EN ESTE PARTIDO: ${num(t.puntos_partido)} puntos</p>`}<p>${t.puntos_partido==null?'TOTAL':'TOTAL SEMANAL'}: ${t.total_titulares?`${num(t.puntos)} (${projectionTotal(t)})`:'— (—)'}</p><p>TITULARES POR JUGAR: ${t.por_jugar}/${t.total_titulares}</p><p>JUGANDO AHORA${D.fantasy_actividad_actual?.alcance==='PARTIDO_REVISADO'?' EN ESTE PARTIDO':''}: ${c.corte_fantasy?t.jugando:liveCount(l.codigo,side,t.jugando)}/${t.total_titulares}${c.corte_fantasy?` · ${esc(matchCut.hora_chile)} Chile`:activityLabel}</p>${t.finalizados_destacados?.length?`<p>YA JUGARON: ${t.finalizados_destacados.map(p=>esc(p.nombre)+' '+num(p.puntos_actuales)).join(', ')}.</p>`:''}${t.otros_revisados?.length?`<p>REVISADOS HASTA UN CORTE PARCIAL: ${t.otros_revisados.map(p=>esc(p.nombre)+' '+num(p.puntos_actuales)).join(', ')}. Pendientes de cierre.</p>`:''}<p>FALTAN: ${(t.pendientes||[]).map(p=>esc(p.nombre)+" ("+(p.puntos_proyectados==null?"pendiente":num(p.puntos_proyectados))+")").join(", ")||"ninguno"}.</p></section>`}).join('')}</div>${l.competidores?.length?`<section class="timeline-block rival quad-rivals"><h4>Rivales en disputa</h4><ul class="timeline-players">${l.competidores.map(p=>`<li><strong>${esc(p.nombre)}</strong> · ${num(p.puntos_actuales)} (${num(p.puntos_proyectados)})<small>${esc(p.equipo_fantasy)} · ${playerIdentity(p.posicion,p.dorsal,p.equipo_nfl)}</small></li>`).join('')}</ul></section>`:''}${historicalRank(l)}</article>`).join('')}</section>`:'';};
const timelinePlayer=p=>`<li><strong>${esc(p.nombre)}</strong><small>${esc(p.liga_codigo)} · ${esc(p.slot)} · ${playerIdentity(p.posicion,p.dorsal,p.equipo_nfl)} · ${projected(p)}${p.estado_participacion==='EXPULSADO'?' · EXPULSADO':p.estado_participacion==='FUERA_POR_LESION'?' · SALIÓ LESIONADO EN Q1':p.estado_participacion==='INACTIVO'?' · INACTIVO':''}</small>${playerCut(p)}</li>`;
const longTermGuide=c=>{
 const g=c.largo_plazo;
 if(!g)return '';
 const ref=r=>`${esc(r.cupon)} · ${esc(r.seleccion)}`;
 const rows=g.objetivos.map(x=>`<li><strong>${esc(x.descripcion)}</strong><small>${x.relacion==='INDIRECTA'?'Efecto divisional indirecto · ':''}${ref(x.referencia)}</small></li>`).join('');
 const neutral=g.incidencias_neutrales.map(x=>`<li>${esc(x.descripcion)}<small>${ref(x.referencia)}</small></li>`).join('');
 const stats=g.rendimiento.map(x=>`<li>${esc(x.descripcion)}<small>${x.referencias.map(ref).join(' · ')}</small></li>`).join('');
 const amounts=g.cupones.map(x=>`<div class="long-term-coupon"><strong>${esc(x.codigo)}</strong><span>Apuesta ${money(x.inversion_centavos)}</span>${x.retorno_calculable?`<span>Cobro potencial ${money(x.retorno_potencial_centavos)}</span><span>Ganancia neta potencial ${money(x.ganancia_neta_potencial_centavos)}</span>`:`<span>Premio bruto referencial ${money(x.premio_clp_estimado_centavos)}</span><span>Cobro potencial y ganancia neta potencial: pendientes de comisión PayPal</span>`}</div>`).join('');
 return `<section class="timeline-block long-term-guide"><h4>🎯 LARGO PLAZO · QUÉ TE CONVIENE</h4><p class="long-term-main">${esc(g.resumen)}</p>${g.conflictos.length?`<div class="long-term-conflicts">${g.conflictos.map(x=>`<p>${esc(x)}</p>`).join('')}</div>`:''}<ul class="long-term-targets">${rows}${neutral}</ul>${stats?`<h5>Rendimiento individual</h5><ul class="long-term-stats">${stats}</ul>`:''}<details class="long-term-amounts"><summary>${g.cupones.length===1?'Ver importes del cupón':'Ver importes de los '+g.cupones.length+' cupones'}</summary>${amounts}</details><p class="muted long-term-note">${esc(g.nota)}</p></section>`;
};
const relatedLegState=(p,code)=>{if(p.estado!=='PENDIENTE')return p.estado;const full=cuponesPorCodigo.find(c=>c.codigo===code);const event=[...D.cronologia,...(D.fantasy_cortes||[])].find(e=>e.evento===p.evento);const legs=event&&full?.piernas.filter(l=>l.evento_id===event.id);return legs?.length&&legs.every(l=>/ACERT|GANAD/i.test(displayLegState(l)))?'GANADO':p.estado};
const relatedGame=(p,code,historical=false)=>{const state=(historical?p.estado:relatedLegState(p,code)) || 'PENDIENTE';return `<div class="related-game"><span><b>${esc(p.momento)}</b>${esc(p.fecha_label)} · ${esc(p.evento)}</span><em class="related-${state.toLowerCase()}">${esc(state)}</em></div>`};
const currentGameStatus=b=>b.piernas.some(p=>/PERD/i.test(p.estado))?'PERDIDO':b.piernas.length&&b.piernas.every(p=>/ACERT|GANAD/i.test(displayLegState(p)))?'ACERTADO':'PENDIENTE';
const isHistoricalCoupon=b=>b.corte_historico==='PREVIA'||Boolean(b.corte_historico)&&b.corte_historico===b.piernas[0]?.corte?.corte;
const gameStatusBadge=b=>{const full=isHistoricalCoupon(b)?null:cuponesPorCodigo.find(x=>x.codigo===b.codigo);if(full?.confirmacion_betano_pendiente)return '<span class="game-status game-status-pending">🟡 CONFIRMACIÓN BETANO PENDIENTE</span>';if(full?.estado==='ACTIVO'&&couponResult(full)==='GANADO')return '<span class="game-status game-status-acertado">✅ CUPÓN GANADO · LIQUIDACIÓN PENDIENTE</span>';if(b.resultado_deportivo==='PERDIDO')return '<span class="game-status game-status-perdido">🔴 CUPÓN PERDIDO</span>';if(b.resultado_deportivo==='GANADO')return '<span class="game-status game-status-acertado">✅ CUPÓN GANADO</span>';const status=currentGameStatus(b);return `<span class="game-status game-status-${status.toLowerCase()}">${status==='ACERTADO'?'🟢':status==='PERDIDO'?'🔴':'🟡'} PARTIDO ${status}</span>`};
const legStatus=p=>`<strong class="timeline-leg-status timeline-leg-${/ACERT|GANAD/i.test(displayLegState(p))?'win':/PERD/i.test(p.estado)?'lost':'pending'}">${legIcon(displayLegState(p))} ${esc(displayLegState(p))}</strong>`;
const couponProgress=b=>{const historical=isHistoricalCoupon(b);const platform=historical?null:cuponesPorCodigo.find(c=>c.codigo===b.codigo);if(platform?.estado_cobro==='PENDIENTE_FINAL_PARTIDO')return '<div class="coupon-progress"><div><strong>Todas las selecciones acertadas</strong><span>Pendiente del cierre del partido para liquidar. Cobro todavía no abonado.</span></div></div>';if(platform?.confirmacion_betano_pendiente)return '<div class="coupon-progress"><div><strong>Criterio PA17 de Houston por confirmar</strong><span>San Francisco acertada; elegibilidad individual Betano pendiente. Sin abono de este cupón.</span></div></div>';if(b.resultado_deportivo==='PERDIDO')return `<div class="coupon-progress"><div><strong>Cupón perdido por una selección fallida</strong><span>Las selecciones sin revisar conservan su estado</span></div></div>`;if(b.resultado_deportivo==='GANADO')return `<div class="coupon-progress"><div><strong>Todas las selecciones acertadas</strong><span>${b.plataforma==='Kalshi'?(b.cobro_real_centavos>0?'Abono confirmado en Kalshi':'Abono pendiente de verificar en Kalshi'):'Abono en Betano sin verificar'}</span></div></div>`;const n=b.total_partidos,full=platform;const pending=full?[...new Set(full.piernas.filter(l=>!/ACERT|GANAD/i.test(displayLegState(l))).map(l=>l.evento_id))]:null;const remaining=pending?pending.length:b.partidos_restantes;const currentPending=pending?b.piernas.some(l=>pending.includes(l.evento_id)):currentGameStatus(b)==='PENDIENTE';const remainingText=n===1?'Partido único del cupón':remaining===0?'Todas las selecciones alcanzadas':remaining===1?(currentPending?'Queda 1 por jugar: este partido':'Queda 1 partido por resolver'):`Quedan ${remaining} por jugar${currentPending?', incluido este':''}`;return `<div class="coupon-progress"><div><strong>Partido ${b.partido_numero} de ${n}</strong><span>${remainingText}</span></div>${b.partidos_relacionados.length?`<div class="related-games"><b>Todos los demás partidos de ${esc(b.codigo)}</b>${b.partidos_relacionados.map(p=>relatedGame(p,b.codigo,historical)).join('')}</div>`:''}</div>`};
const timelineBets=c=>`${c.apuestas.length||!c.polla_futbol?`<section class="timeline-block bets"><h4>🎟️ APUESTAS</h4>${c.apuestas.length?c.apuestas.map(b=>`<div class="timeline-bet ${b.doctor?'doctor-timeline-bet':''}"><div class="timeline-bet-head"><strong>${esc(b.codigo)} <small>(${b.total_partidos} partido${b.total_partidos===1?'':'s'})</small>${b.doctor?` <span class="doctor-badge">🩺 ${esc(b.doctor.fuente_doctor)}${b.doctor.tipo_recomendacion==='ALTERNATIVA_ADAPTADA'?' · ALTERNATIVA ADAPTADA':''}</span>`:''}</strong>${gameStatusBadge(b)}</div>${couponProgress(b)}<div class="bet-money"><span>Apuesta ${b.apuesta_gratis_centavos?`${money(b.apuesta_gratis_centavos)} gratis`:money(b.apuesta_centavos)}</span><span>Cobro ${money(b.cobro_potencial_centavos)}</span><span>Neto ${money(b.ganancia_neta_potencial_centavos)}</span></div><ul>${b.piernas.map(p=>`<li>${esc(p.seleccion)}${legStatus(p)}<small>${propIdentity(p)?`${propIdentity(p)} · `:''}${esc(p.mercado)}</small>${cutLabel(conditionReached(p)?{...p.corte,estado_provisional:"ACERTADA",detalle:"Condición alcanzada; liquidación pendiente."}:p.corte)}</li>`).join('')}</ul></div>`).join(''):'<p class="timeline-empty">Sin apuestas en este partido</p>'}</section>`:''}`;
const fantasyMatchSummary=c=>{
  const leagues=c.corte_fantasy?.ligas;
  if(!Array.isArray(leagues)||!leagues.length)return '';
  const teams=new Map();
  for(const league of leagues){
    for(const side of ['propio','rival']){
      if(side==='rival'&&league.all_play)continue;
      for(const player of league[side]?.jugadores||[]){
        const team=player.equipo_nfl;
        if(!teams.has(team))teams.set(team,new Map());
        const players=teams.get(team);
        const key=player.player_id||player.espn_id||player.nombre;
        if(!players.has(key))players.set(key,{player,lines:[]});
        players.get(key).lines.push({side,league:league.codigo,player});
      }
    }
  }
  const ordered=[c.local_codigo||c.corte?.local,c.visitante_codigo||c.corte?.visitante,...teams.keys()];
  return [...new Set(ordered)].filter(team=>teams.has(team)).map(team=>
    `<section class="timeline-block fantasy-match-summary"><h4>${esc(team)}</h4><ul class="timeline-players">${[...teams.get(team).values()].map(({player,lines})=>
      `<li><strong>${esc(player.nombre)}</strong><small>${playerIdentity(player.posicion,player.dorsal,team)}</small>${lines.map(({side,league,player})=>
        `<small>${side==='propio'?'🟢 Tú':'🔴 Rival'} · ${esc(league)} · ${esc(player.slot)} · ${player.puntos_actuales==null?'—':num(player.puntos_actuales)+' pts reales'} · proy. ${projected(player)}</small>`
      ).join('')}</li>`
    ).join('')}</ul></section>`
  ).join('');
};
const fantasyMatchPlayers=c=>fantasyMatchSummary(c)||`<section class="timeline-block own"><h4>🟢 TÚ · FANTASY</h4>${c.fantasy_propios.length?`<ul class="timeline-players">${c.fantasy_propios.map(timelinePlayer).join('')}</ul>`:'<p class="timeline-empty">Sin titulares propios</p>'}</section><section class="timeline-block rival"><h4>🔴 RIVAL · FANTASY</h4>${c.fantasy_rivales.length?`<ul class="timeline-players">${c.fantasy_rivales.map(timelinePlayer).join('')}</ul>`:'<p class="timeline-empty">Sin titulares rivales</p>'}</section>`;
const summaryTeamDot={
  ARI:'🔴',ATL:'🔴',BAL:'🟣',BUF:'🔵',CAR:'🔵',CHI:'🟠',CIN:'🟠',CLE:'🟠',
  DAL:'🔵',DEN:'🟠',DET:'🔵',GB:'🟢',HOU:'🔵',IND:'🔵',JAX:'🟢',KC:'🔴',
  LAC:'🔵',LAR:'🔵',LV:'⚫',MIA:'🟢',MIN:'🟣',NE:'🔵',NO:'⚫',NYG:'🔵',
  NYJ:'🟢',PHI:'🟢',PIT:'🟡',SEA:'🔵',SF:'🔴',TB:'🔴',TEN:'🔵',WSH:'🔴'
};
const timelineFantasySummary=c=>{
  const local=c.local_codigo||c.corte?.local;
  const visitor=c.visitante_codigo||c.corte?.visitante;
  const teams=[...new Set([local,visitor].filter(Boolean))];
  const leagues=c.corte_fantasy?.ligas;
  const sideRows=(side,fallback)=>{
    const players=new Map();
    const rows=Array.isArray(leagues)&&leagues.length
      ? leagues.filter(l=>side==='propio'||!l.all_play).flatMap(l=>
        (l[side]?.jugadores||[]).map(player=>({player,league:l.codigo})))
      : fallback.map(player=>({player,league:player.liga_codigo}));
    if(side==='rival')for(const l of leagues||[])for(const player of l.competidores||[])rows.push({player,league:l.codigo});
    for(const {player,league} of rows){
      const team=player.equipo_nfl;
      if(!teams.includes(team))continue;
      const key=team+'|'+(player.player_id||player.espn_id||player.nombre);
      if(!players.has(key))players.set(key,{player,leagues:new Set(),actual:new Set(),projected:new Set()});
      const record=players.get(key);
      if(league)record.leagues.add(league);
      const actual=player.puntos_actuales??(c.corte_fantasy?.corte==='PREVIA'||c.corte?.corte==='PREVIA'?0:null);
      if(actual!=null)record.actual.add(Number(actual));
      if(player.puntos_proyectados!=null)record.projected.add(Number(player.puntos_proyectados));
    }
    const values=(numbers,empty)=>[...numbers].sort((a,b)=>a-b).map(num).join(' / ')||empty;
    return teams.flatMap(team=>[...players.values()].filter(({player})=>player.equipo_nfl===team).map(record=>{
      const p=record.player;
      const identity=[p.posicion,team,p.dorsal!=null?'#'+p.dorsal:null].filter(Boolean).map(esc).join(' ');
      const leagueLabel=[...record.leagues].map(esc).join(', ');
      const exclusive=side==='rival'&&!(leagues||[]).some(l=>l.propio?.jugadores?.some(x=>x.equipo_nfl===team&&x.nombre===p.nombre));
      return `<li>${summaryTeamDot[team]||'⚪'}${exclusive?'⚫':''} <b>${esc(p.nombre)}</b> · ${identity}: ${values(record.actual,'—')} (${values(record.projected,'pendiente')})${leagueLabel?' ('+leagueLabel+')':''}</li>`;
    })).join('');
  };
  const side=(title,rows)=>`<section><h5>${title}</h5>${rows?'<ul class="timeline-players">'+rows+'</ul>':'<p class="timeline-empty">Sin titulares en este partido.</p>'}</section>`;
  const matchup=teams.map(team=>(summaryTeamDot[team]||'⚪')+' '+esc((team===local?c.local:c.visitante)||team)).join(' / ');
  return `<div class="timeline-columns bets-only"><section class="timeline-block timeline-fantasy-summary"><h4>Resumen · ${matchup}</h4>${side('Míos',sideRows('propio',c.fantasy_propios||[]))}${side('Rivales',sideRows('rival',c.fantasy_rivales||[]))}</section></div>`;
};
document.querySelector('#timeline').innerHTML=cronologiaOrdenada.length?cronologiaOrdenada.map((entry,i)=>{const frozen=entry.corte_fantasy?.cupones_corte;const c=frozen?{...entry,apuestas:frozen}:entry;return `<article class="timeline-card" data-event-id="${esc(c.id)}" data-game-cut="${esc(c.corte_fantasy?.corte??c.corte?.corte??'')}"><div class="game-row"><div><div class="timeline-order">${i+1} · ${esc(c.deporte)}</div><h3>${sportIcon(c.deporte)} ${esc(c.evento)}</h3><div class="game-meta">${esc(c.fecha_label)} · hora de Chile</div></div><div class="timeline-counts">${c.polla_futbol?`<span>Polla</span>`:''}${c.apuestas.length||!c.largo_plazo?`<span>${c.apuestas.length} ${c.apuestas.length===1?'cupón':'cupones'}</span>`:''}${c.largo_plazo?.cupones?.length?`<span>🎯 Largo plazo · ${c.largo_plazo.cupones.map(b=>esc(b.codigo)).join(' · ')}</span>`:''}${c.mostrar_fantasy?`<span>${c.fantasy_propios.length} tuyos</span><span>${c.fantasy_rivales.length} rivales</span>`:''}</div></div>${gameCut(c.corte)}${c.corte_fantasy?matchCutTotals(c.corte_fantasy):''}${pregameLeagues(c)}<div class="timeline-columns bets-only">${poolMatch(c.polla_futbol)}${(c.seguimiento_cfp || c.seguimiento_campeon) && !c.apuestas.length ? '' : timelineBets(c)}</div>${longTermGuide(c)}${c.mostrar_fantasy?timelineFantasySummary(c):''}</article>`;}).join(''):'<div class="notice"><strong>Todo al día:</strong> no hay partidos pendientes de revisión.</div>';

if(Array.isArray(D.agenda_notas)) {
 const notes=document.createElement('section');
 notes.id='agenda-notas';
 notes.innerHTML=D.agenda_notas.map(n=>`<article class="notice"><strong>${esc(n.titulo)}</strong><p>${esc(n.texto)}</p></article>`).join('');
 document.querySelector('#timeline').append(notes);
}
const linkedFootballCard=c=>`<article class="fantasy-cut-card" data-event-id="${esc(c.id)}" data-game-cut="${esc(c.corte.corte)}"><h3>${sportIcon(c.deporte)} ${esc(c.evento)}</h3>${gameCut(c.corte)}<div class="timeline-columns bets-only">${timelineBets(c)}</div></article>`;
window.renderSportCenterLinkedFootball=c=>document.querySelector('#cronologia').insertAdjacentHTML('afterbegin',linkedFootballCard(c));
const renderHistoryCard=c=>c.cortes_futbol_guardados||(c.deporte==='NCAA'&&c.corte?.corte==='FINAL'&&c.apuestas?.length)?linkedFootballCard(c):`<article class="fantasy-cut-card" data-event-id="${esc(c.id)}" data-game-cut="${esc(c.corte_fantasy?.corte??c.corte?.corte??'')}"><h3>${sportIcon(c.deporte)} ${esc(c.evento)}</h3>${gameCut(c.corte)}${c.corte_fantasy?matchCutTotals(c.corte_fantasy):''}${D.cronologia.some(e=>e.id===c.id&&(e.corte_fantasy?.corte??e.corte?.corte)===(c.corte_fantasy?.corte??c.corte?.corte))?'':pregameLeagues(c)}<div class="timeline-columns">${c.corte_fantasy?.cupones_corte?timelineBets({...c,apuestas:c.corte_fantasy.cupones_corte}):''}${fantasyMatchPlayers(c)}</div></article>`;
window.renderSportCenterLinkedNfl=cut=>{
  const chronology=document.querySelector('#cronologia');
  chronology.insertAdjacentHTML('afterbegin',renderHistoryCard(cut));
  chronology.firstElementChild.insertAdjacentHTML('beforeend',timelineFantasySummary(cut));
};
window.renderSportCenterHistory=(container,fields)=>{
  container.replaceChildren();
  const visible=activeFantasyView(fields);
  const cards=[...(visible.fantasy_cortes||[]),...(visible.eventos_revisados_archivo||[])];
  const validCards=cards.filter(c=>Array.isArray(c.fantasy_propios)&&Array.isArray(c.fantasy_rivales));
  if(validCards.length){
    const grid=document.createElement('div');
    grid.className='fantasy-cut-grid';
    grid.innerHTML=validCards.map(renderHistoryCard).join('');
    container.append(grid);
  }
  for(const [name,rows] of Object.entries(visible)){
    if(!/^posiciones_semana\d+_archivo$/.test(name))continue;
    for(const table of rows){
      const article=document.createElement('article');
      article.className='standings';
      const title=document.createElement('h3');
      title.textContent=decodeText(table.codigo)+' · Semana '+table.semana;
      article.append(title);
      if(typeof standingsGrid==='function')article.insertAdjacentHTML('beforeend',standingsGrid(table,true));
      else {
        const ranking=document.createElement('ol');
        for(const row of table.filas){
          const item=document.createElement('li');
          item.textContent=decodeText(row.equipo)+' · '+num(row.puntos)+' puntos';
          ranking.append(item);
        }
        article.append(ranking);
      }
      container.append(article);
    }
  }
};
document.querySelector('#fantasy-live-cuts').innerHTML=D.fantasy_cortes.length?D.fantasy_cortes.map(renderHistoryCard).join(''):'<p class="notice">Todavía no hay cortes de partidos con titulares Fantasy.</p>';

if(D.corte_partido?.multiple)document.querySelector('#fantasy-live-cuts').insertAdjacentHTML('afterbegin',`<article class="fantasy-cut-card batch-q3-cut"><h3>🏈 ${esc(D.corte_partido.titulo||'Todos los partidos de las 14:00 Chile')} · ${esc(D.corte_partido.corte)}</h3><p>${D.corte_partido.corte==='EN_VIVO'?`Corte en vivo guardado a las ${esc(D.corte_partido.hora_chile)} Chile. Cada encuentro conserva su cuarto, reloj y última jugada; no se incluye información posterior.`:D.corte_partido.corte==='PREVIA'?`Previa histórica, antes del kickoff de las ${esc(D.corte_partido.inicio_chile||'14:00')} Chile. Sin información posterior de estos partidos.`:D.corte_partido.corte==='MIXTO'?esc(D.corte_partido.limite):D.corte_partido.corte==='FINAL'?(D.meta.semana_resultados_final?'Resultados finales verificados. Semana Fantasy completada.':'Resultados finales verificados. La semana Fantasy sigue provisional.'):D.corte_partido.corte==='FIN_Q1'?'Cierre del primer cuarto de cada encuentro, sin jugadas posteriores.':D.corte_partido.corte==='FIN_Q2'?'Cierre del segundo cuarto de cada encuentro, sin jugadas posteriores.':'Cierre del tercer cuarto de cada encuentro, sin jugadas posteriores.'} Los demás partidos conservan su corte registrado.</p><div class="batch-game-cuts">${D.corte_partido.partidos.map(c=>`<section>${gameCut(c)}<p>${esc(c.hora_chile)} Chile · ${D.corte_partido.corte==='MIXTO'?(c.corte==='FINAL'?'FINAL':`Q${c.periodo}, ${esc(c.reloj)}`):D.corte_partido.corte==='EN_VIVO'?`Q${c.periodo} · ${esc(c.reloj)}`:D.corte_partido.corte==='PREVIA'?`PREVIA · inicio ${esc(D.corte_partido.inicio_chile||'14:00')}`:D.corte_partido.corte==='FINAL'?'FINAL':D.corte_partido.corte==='FIN_Q1'?'Q1, 0:00':D.corte_partido.corte==='FIN_Q2'?'Q2, 0:00':'Q3, 0:00'}</p></section>`).join('')}</div>${matchCutTotals(D.corte_partido)}${pregameLeagues({id:D.corte_partido.evento})}</article>`);

document.querySelectorAll('.reveal').forEach(btn=>btn.addEventListener('click',()=>{const box=btn.closest('.spoiler');box.classList.toggle('locked');const timeline=!!btn.closest('#cronologia');const show=btn.dataset.show||(timeline?'👁 Mostrar cronología':'👁 Mostrar resultados');const hide=btn.dataset.hide||(timeline?'🙈 Ocultar cronología':'🙈 Ocultar resultados');btn.textContent=box.classList.contains('locked')?show:hide;}));
const links=[...document.querySelectorAll('.tabs a')],sections=[...document.querySelectorAll('main section')];
const observer=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)links.forEach(a=>a.classList.toggle('active',a.getAttribute('href')===`#${e.target.id}`));}),{rootMargin:'-35% 0px -60% 0px'});sections.forEach(s=>observer.observe(s));

const lineupWeek=officialRosters?.semana||D.meta.semana_alineaciones||D.alineaciones_propuestas[0]?.semana||4;
const resultsWeek=lineupIsPlanning?reviewedLineupWeek:(D.meta.semana_resultados||D.posiciones[0]?.semana||4);
document.querySelector('#fantasy .eyebrow').textContent=decodeText(`NFL FANTASY · SEMANA ${lineupWeek}`);
document.querySelector('#fantasy .lineup-notice').textContent='Las alineaciones vigentes siguen a DataForce. Los cortes de partido conservan las alineaciones y los puntos usados en cada informe de Telegram.';
document.querySelectorAll('#fantasy .fantasy-results-heading .eyebrow')[0].textContent=`WAIVERS · SEMANA ${D.meta.semana_waivers||5}`;
document.querySelectorAll('#fantasy .fantasy-results-heading .eyebrow')[1].textContent=`RESULTADOS · SEMANA ${resultsWeek}`;
document.querySelectorAll('#fantasy .lineup-notice')[1].textContent='Pujas, propuestas y adjudicaciones conservan su estado individual. Ningún movimiento fue ejecutado por el asistente.';
document.querySelector('#tablas h2').textContent=decodeText(D.duelos_semana8?`Tablas simuladas · Semana ${resultsWeek} si cerrara ahora`:`Tablas · Semana ${resultsWeek} al corte`);
document.querySelector('#tablas .notice').textContent=decodeText(D.duelos_semana8?"Simulación con los puntos del domingo diurno. Récord S7 más resultado hipotético S8; SNF y lunes pendientes.":D.meta.semana_resultados===8?`Semana 8 provisional: cortes guardados en ${esc(D.meta.corte_label)}. Los demás partidos conservan su última revisión. Récords confirmados hasta S7; V.P. S8 provisionales, sin acreditación final.`:'Semana 6 completa: todos los partidos revisados. COPPER 142: base V.P. de la captura hasta S5 más V.P. ganados en S6; acumulado calculado por el dashboard.');

if(D.meta.version_datos==='20261027-dal-phi-final'){document.querySelector('#tablas h2').textContent='Tablas finales · Semana 7';document.querySelector('#tablas .notice').textContent='Semana 7 completada. Tablas calculadas desde la base S6 y los catorce partidos finales, con TE Premium corregido en COPPER 142. La API de standings aún conserva la base S6; pendiente ratificación de DataForce.';}


if(D.meta.semana_resultados_final){document.querySelector('#tablas h2').textContent=`Tablas finales · Semana ${resultsWeek}`;document.querySelector('#tablas .notice').textContent='Semana '+resultsWeek+' terminada: todos los partidos revisados y cero titulares pendientes. Historial oficial DataForce y TE Premium verificado; los VP se calculan según el reglamento. Las alineaciones de la semana siguiente se muestran por separado.';}

if(resultsWeek===10&&!D.meta.semana_resultados_final&&D.posiciones_semana9_archivo&&D.duelos_semana10){document.querySelector("#tablas h2").textContent=D.corte_partido?.semana===10&&D.corte_partido.corte!=="PREVIA"?"Tablas · Semana 10 al corte revisado · Semana 9 cerrada":"Tablas · Semana 9 cerrada e inicio de Semana 10";}


// Active S11 previews and historical S10 closure are intentionally separate.
if(D.rosters_actuales_semana11){
 document.querySelector('#fantasy h2').textContent=`Semana ${lineupWeek} · tus alineaciones y rivales`;
 document.querySelector('#lineup-comparisons').insertAdjacentHTML('beforebegin','<p class="notice">Proyecciones estimadas: ESPN ajustado a reglas de cada liga. Fuente ESPN adaptada al scoring. Sin proyección verificada: pendiente. La proyección no confirma el alta médica. BYE vale 0 porque no tiene partido.</p>');
 document.querySelector('#fantasy-list').insertAdjacentHTML('beforebegin',`<h3>Resultados Fantasy · Semana ${resultsWeek}${D.meta.semana_resultados_final?' cerrada':' al corte revisado'}</h3>`);
 document.querySelector('#fantasy-live-cuts').closest('.fantasy-cut-wrap').querySelector('button').textContent='👁 Ver partidos y cortes revisados';
 document.querySelector('#fantasy-live-cuts').closest('.fantasy-cut-wrap').querySelector('button').dataset.show='👁 Ver partidos y cortes revisados';
 document.querySelector('#lineup-comparisons').insertAdjacentHTML('afterend',`<details id="s11-all-duels"><summary>Los 24 duelos oficiales · Semana 11</summary>${D.duelos_semana11.map(t=>`<article><h3>${esc(t.codigo)}</h3><ul>${t.partidos.map(p=>`<li>${esc(p.equipo_a)} vs. ${esc(p.equipo_b)} · ${num(p.puntos_a)}–${num(p.puntos_b)}</li>`).join('')}</ul></article>`).join('')}</details>`);
}
if(D.meta.tablas_actualizadas_en){
 const panel=document.querySelector('#probabilidades');
 panel.querySelector('.eyebrow').textContent='FANTASY · CIERRE DE TEMPORADA REGULAR';
 panel.querySelector('h2').textContent='Clasificación y próximas semanas';
 document.querySelector('#probability-note').textContent='S14 es la última fecha regular de COPPER 220, BRONZE 178 y COPPER 142. En SILVER 142, el Toilet Bowl va de S14 a S17. S18 queda fuera de Fantasy.';
 document.querySelector('#probability-list').innerHTML=D.clasificacion_fantasy.map(l=>`<article class="standings"><h3>${esc(l.codigo)}</h3><p><strong>${esc(l.estado)}</strong></p><p>${esc(l.foco)}</p><p>${esc(l.comparacion)}</p><a href="${esc(l.fuente)}" target="_blank" rel="noopener noreferrer">Reglamento oficial DataForce</a></article>`).join('');
 document.querySelector('#tablas .notice').textContent=decodeText(D.meta.tablas_nota||'COPPER 220, BRONZE 178 y COPPER 142 al cierre de S13. SILVER 142 muestra su fase regular cerrada en S12.');
}else if(D.probabilidades_clasificacion){
 const P=D.probabilidades_clasificacion;
 document.querySelector('#probability-note').textContent=P.nota;
 document.querySelector('#probability-list').innerHTML=P.ligas.map(l=>`<article class="standings probability-card"><h3>${esc(l.codigo)} · ${esc(l.probabilidad_label)}</h3><p><strong>Supuesto: ganas tu duelo S11 ante ${esc(l.rival)}.</strong></p><p>${esc(l.situacion)}</p><h4>Resultados que te favorecen</h4><ul>${l.ayudas.map(z=>`<li>${esc(z)}</li>`).join('')}</ul><p>${esc(l.objetivo)}</p><details><summary>Método y sensibilidad del modelo</summary><p>${esc(P.metodo)}</p><p>Variantes: ${num(l.rango[0])}%–${num(l.rango[1])}%. Sensibilidad del modelo; no es intervalo de confianza.</p></details><a href="https://www.dataforceff.com/fantasy-football-rules" target="_blank" rel="noopener noreferrer">Reglas DataForce</a></article>`).join('');
}

};
