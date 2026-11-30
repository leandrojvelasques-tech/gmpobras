'use client';

import { HeaderLogo } from './HeaderLogo';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, MapPin, Video, Lightbulb, House, Wallet, FileText, MessageCircle } from 'lucide-react';
import Image from 'next/image';
import { argentinaDate, availableTimes, firstAvailableDate, formatAppointmentDate, lastBookingMonth, nextAvailableSlots } from '../../lib/appointment-schedule.mjs';
import { ProjectCards } from './ProjectCards';
import { FaqList } from './FaqList';
import { SiteFooter } from './SiteFooter';
import { bookingFaqs } from '../data/faqs';
import { projects } from '../data/projects';
import { whatsappUrl, whatsappDisplay, contactEmail } from '../../lib/contact';
import { readBookingReceipt, bookingReceiptKey } from '../../lib/booking-receipt.mjs';
import { googleCalendarLink } from '../../lib/appointment-email.mjs';
import { availabilityMessage, BookingRequestError, loadAvailability, readBookingResponse } from '../../lib/booking-api.mjs';

const projectTypes = ['Vivienda nueva', 'Ampliación', 'Consultorio', 'Local comercial', 'Otro proyecto'];
const projectStages = ['Todavía es una idea inicial', 'Ya tengo terreno o inmueble', 'Ya tengo anteproyecto o planos', 'La obra ya está iniciada'];
const initialDetails = { projectType: '', city: '', address: '', projectDetail: '', stage: '', budget: '', materialLink: '' };
const officeAddress = 'Ramos Mejía 298 · Comodoro Rivadavia';
const officeMapUrl = 'https://www.google.com/maps/dir/?api=1&destination=Ramos+Mej%C3%ADa+298%2C+Comodoro+Rivadavia%2C+Chubut';
const featuredProject = projects.find(project => project.slug === 'vivienda-gabriel-ambrozy');
const projectWhatsAppUrl = `${whatsappUrl}?text=${encodeURIComponent('Hola, Gustavo. Quiero consultar por una obra en ___')}`;
const scheduleWhatsAppUrl = `${whatsappUrl}?text=${encodeURIComponent('Hola, Gustavo. Quisiera coordinar una consulta en otro horario. ¿Podemos buscar una opción?')}`;

export function AppointmentFlow({ thankYou = false, preview = false }: { thankYou?: boolean; preview?: boolean }) {
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [month, setMonth] = useState('');
  const [today, setToday] = useState('');
  const [contact, setContact] = useState({ firstName: '', lastName: '', email: '', phone: '' });
  const [meetingMode, setMeetingMode] = useState<'presencial' | 'virtual' | ''>('');
  const [confirmed, setConfirmed] = useState(false);
  const [confirmationId, setConfirmationId] = useState<number | null>(null);
  const [notification, setNotification] = useState('disabled');
  const [booked, setBooked] = useState<{ date: string; time: string }[]>([]);
  const [availabilityReady, setAvailabilityReady] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const availabilityInFlight = useRef(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [detailsToken, setDetailsToken] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [details, setDetails] = useState(initialDetails);
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [error, setError] = useState('');
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const contactHeading = useRef<HTMLHeadingElement>(null);
  async function refreshAvailability(initial = false) {
    if (preview) {
      setBooked([]); setAvailabilityReady(true);
      if (initial) { const date = firstAvailableDate([]); setSelectedDate(date); setMonth(date.slice(0, 7)); }
      return;
    }
    if (availabilityInFlight.current) return;
    availabilityInFlight.current = true;
    setAvailabilityLoading(true);
    try {
      const bookedSlots = await loadAvailability();
      setBooked(bookedSlots); setAvailabilityReady(true); setAvailabilityError('');
      const date = firstAvailableDate(bookedSlots);
      if (initial) {
        setSelectedDate(date); setMonth(date ? date.slice(0, 7) : argentinaDate().slice(0, 7));
      } else {
        setSelectedDate(current => current || date);
        setMonth(current => current || (date ? date.slice(0, 7) : argentinaDate().slice(0, 7)));
      }
    } catch { setAvailabilityReady(false); setAvailabilityError(availabilityMessage); }
    finally { availabilityInFlight.current = false; setAvailabilityLoading(false); }
  }

  useEffect(() => {
    if (thankYou) {
      let receipt;
      try { receipt = readBookingReceipt(window.sessionStorage.getItem(bookingReceiptKey)); } catch { receipt = null; }
      if (!receipt) { window.location.replace('/agendar'); return; }
      setSelectedDate(receipt.date); setSelectedTime(receipt.time); setMeetingMode(receipt.meetingMode);
      setConfirmationId(receipt.id); setDetailsToken(receipt.detailsToken); setNotification(receipt.notification);
      setDetails(receipt.details); setConfirmed(true);
      if (!receipt.tracked) {
        window.dispatchEvent(new CustomEvent('gmp:appointment-booked', { detail: { booking_id: receipt.id } }));
        const analytics = window as typeof window & { gtag?: (...args: unknown[]) => void };
        analytics.gtag?.('event', 'appointment_booked', { booking_id: String(receipt.id) });
        try { window.sessionStorage.setItem(bookingReceiptKey, JSON.stringify({ ...receipt, tracked: true })); } catch { /* The booking remains confirmed if storage becomes unavailable. */ }
      }
      return;
    }
    setToday(argentinaDate()); setMonth(argentinaDate().slice(0, 7));
    void refreshAvailability(true);
    const model = new URLSearchParams(window.location.search).get('modelo');
    if (model) setDetails((current) => ({ ...current, projectType: 'Vivienda nueva', projectDetail: `Me interesa el modelo ${model}.` }));
    const timer = window.setInterval(() => { void refreshAvailability(); }, 60000);
    return () => window.clearInterval(timer);
  }, [thankYou, preview]);
  useEffect(() => { if (confirmed) confirmationHeading.current?.focus(); }, [confirmed]);
  useEffect(() => { if (selectedTime) contactHeading.current?.focus(); }, [selectedTime]);

  const dates: (string | null)[] = [];
  if (month) {
    const [year, monthNumber] = month.split('-').map(Number);
    const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
    for (let i = 0; i < (firstDay.getUTCDay() + 6) % 7; i++) dates.push(null);
    const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) dates.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  const monthLabel = month ? new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`)) : '';
  const times = selectedDate && availabilityReady ? availableTimes(selectedDate, booked) : [];
  const upcomingSlots = availabilityReady ? nextAvailableSlots(booked) : [];
  const availabilityFailed = Boolean(availabilityError) && !availabilityLoading;
  const noUpcomingSlots = availabilityReady && !upcomingSlots.length;

  function trackWhatsAppClick(placement: 'intro' | 'horarios') {
    if (preview) return;
    const analytics = window as typeof window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.('event', 'agenda_whatsapp_click', { placement });
  }

  function changeMonth(offset: number) {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
    const next = date.toISOString().slice(0, 7);
    if (next < argentinaDate().slice(0, 7) || next > lastBookingMonth()) return;
    setMonth(next);
    setSelectedDate(''); setSelectedTime(''); setError('');
  }
  function updateDetail(field: keyof typeof details, value: string) {
    setDetails((current) => ({ ...current, [field]: value })); setDetailsSaved(false);
  }
  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) return;
    if (!meetingMode || !acceptedPrivacy || submitting) return;
    if (!availabilityReady || !availableTimes(selectedDate, booked).includes(selectedTime)) { setSelectedTime(''); setError('Elegí uno de los horarios disponibles.'); return; }
    setError(''); setSubmitting(true);
    try {
      const response = await fetch('/api/consultas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: `${contact.firstName.trim()} ${contact.lastName.trim()}`, email: contact.email, phone: contact.phone,
        meetingMode: meetingMode === 'presencial' ? 'Presencial en la oficina' : 'Virtual por Google Meet',
        preferredDay: selectedDate, preferredTime: selectedTime, acceptedPrivacy,
      }) });
      if (response.status === 409) { await refreshAvailability(); setSelectedTime(''); }
      const result = await readBookingResponse(response, 'No pudimos confirmar la reserva. Tus datos siguen en pantalla. Consultanos por WhatsApp antes de volver a enviarla.') as { consultation?: { id: number }; detailsToken?: string; notification?: string };
      if (!result.consultation?.id || !result.detailsToken) throw new BookingRequestError('No pudimos confirmar la reserva. Consultanos por WhatsApp antes de volver a enviarla.');
      setConfirmationId(result.consultation.id); setDetailsToken(result.detailsToken); setNotification(result.notification || 'disabled'); setConfirmed(true);
      try {
        window.sessionStorage.setItem(bookingReceiptKey, JSON.stringify({
          id: result.consultation.id, detailsToken: result.detailsToken, notification: result.notification || 'disabled',
          date: selectedDate, time: selectedTime, meetingMode, details, createdAt: Date.now(), tracked: false,
        }));
        window.location.assign('/agendar/gracias');
      } catch { /* Keep the confirmed booking visible if browser storage is unavailable. */ }
    } catch (error) { setError(error instanceof BookingRequestError ? error.message : 'No pudimos confirmar la reserva. Tus datos siguen en pantalla. Consultanos por WhatsApp antes de volver a enviarla.'); }
    finally { setSubmitting(false); }
  }
  async function saveDetails(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingDetails) return;
    setSavingDetails(true); setDetailsError(''); setDetailsSaved(false);
    try {
      const response = await fetch('/api/consultas', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        ...details, projectStages: details.stage ? [details.stage] : [], id: confirmationId, detailsToken,
      }) });
      const result = await readBookingResponse(response, 'No pudimos guardar los detalles. Tu reserva sigue confirmada; podés volver a intentar.') as { consultation?: { id: number } };
      if (!result.consultation) throw new BookingRequestError('No pudimos guardar los detalles. Tu reserva sigue confirmada.');
      setDetailsSaved(true);
    } catch (error) { setDetailsError(error instanceof BookingRequestError ? error.message : 'No pudimos guardar los detalles. Tu reserva sigue confirmada; podés volver a intentar.'); }
    finally { setSavingDetails(false); }
  }

  if (thankYou && !confirmed) return <main className="booking-page"><p role="status">Consultando tu confirmación…</p></main>;

  return (
    <main className={`booking-page booking-direct${thankYou ? '' : ' booking-improved'}`}>
      {preview && <div className="booking-preview-note">Vista previa para revisión · Horarios de ejemplo · No se crean reservas ni se envían avisos.</div>}
      <header className="booking-header">
        <a href="/" className="booking-brand" aria-label="Volver al inicio de GMP Obras"><HeaderLogo /></a>
        <a href="/" className="booking-back"><ArrowLeft aria-hidden="true" size={17} /> Volver al sitio</a>
      </header>
      <div className="booking-layout">
        <aside className="booking-intro">
          <div className="booking-intro-copy">
            <p className="section-kicker section-kicker-light">Consulta inicial · Sin costo</p>
            <h1>{thankYou ? 'Gracias por agendar tu cita.' : 'Consultá por tu obra con Gustavo.'}</h1>
            <p>{thankYou ? 'Encontrá acá los datos de tu consulta con Gustavo.' : '¿Tenés dudas sobre tu proyecto o sobre cómo empezar?'}</p>
            {thankYou && <>
              <div className="booking-budget-note"><strong>Presupuestos en 72 horas</strong><span>Después de la consulta.</span></div>
              <div className="booking-facts"><span><Clock3 size={17} aria-hidden="true" />45 minutos</span><span><MapPin size={17} aria-hidden="true" />Comodoro Rivadavia · Rada Tilly</span></div>
            </>}

            {!thankYou && (
              <div className="booking-intro-actions">
                <a className="button booking-intro-schedule" href="#elegir-turno"><CalendarDays size={18} aria-hidden="true" /> Elegir horario</a>
                <a className="button booking-intro-whatsapp" href={projectWhatsAppUrl} target="_blank" rel="noreferrer" onClick={() => trackWhatsAppClick('intro')}><MessageCircle size={18} aria-hidden="true" /> Consultar por WhatsApp</a>
              </div>
            )}
            {!thankYou && featuredProject?.heroImage && (
              <a className="booking-featured-project" href={`/proyectos/${featuredProject.slug}`}>
                <span className="booking-featured-photo">
                  <Image src={featuredProject.heroImage.src} alt={featuredProject.heroImage.alt} fill sizes="104px" />
                </span>
                <span className="booking-featured-copy"><strong>Vivienda familiar con Cassaforma</strong><span>Ver obra y fotos <ArrowRight size={16} aria-hidden="true" /></span></span>
              </a>
            )}
            {!thankYou && <p className="booking-stage-note">Podés consultar en cualquier etapa, aunque todavía no tengas planos o la obra ya esté iniciada. <strong>La consulta inicial no tiene costo.</strong></p>}
          </div>
          <figure className="booking-photo">
            <Image src={thankYou ? "/gustavo-pinto-atendiendo-consulta.webp" : "/gustavo-pinto-explicando-plano-gmp-obras.webp"} alt={thankYou ? "Gustavo Pinto atiende una consulta en su oficina." : "Gustavo Pinto revisa un plano junto a un cliente en la oficina de GMP Obras."} width={1200} height={1600} unoptimized priority />
            <figcaption><strong>Gustavo Pinto</strong><span>Maestro mayor de obras · GMP Obras</span></figcaption>
          </figure>
        </aside>
        <section className="booking-card" id="elegir-turno" aria-labelledby="booking-title" tabIndex={-1}>
          {confirmed ? (
            <div className="booking-prepared">
              <span><Check size={28} aria-hidden="true" /></span>
              <p className="section-kicker">Consulta confirmada</p>
              <h2 id="booking-title" ref={confirmationHeading} tabIndex={-1}>Tu consulta está confirmada.</h2>
              <p className="booking-date-summary"><CalendarDays size={20} aria-hidden="true" /><strong>{formatAppointmentDate(selectedDate)}<br />{selectedTime} · 45 minutos</strong></p>
              <div className="booking-meeting-summary">
                {meetingMode === 'presencial' ? <><MapPin size={20} aria-hidden="true" /><div><strong>Presencial en la oficina</strong><p>{officeAddress}</p><a href={officeMapUrl} target="_blank" rel="noreferrer">Cómo llegar</a></div></> : <><Video size={20} aria-hidden="true" /><div><strong>Virtual por Google Meet</strong><p>El enlace de la videollamada se coordina por correo con Gustavo.</p></div></>}
              </div>
              <p>Tu reserva quedó guardada con el número <strong>#{confirmationId}</strong>. El horario ya está reservado para vos.</p>
              <p className="booking-demo-confirmation">{notification === 'accepted' ? 'Te enviamos la confirmación por correo.' : notification === 'test' ? 'La confirmación se envió al correo de pruebas.' : notification === 'pending' ? 'La reserva está confirmada. El correo está pendiente de envío.' : 'La reserva está confirmada. Los avisos por correo todavía no están activos.'}</p>
              <p>Ante cualquier consulta, escribinos a <a href={`mailto:${contactEmail}`}>{contactEmail}</a> o por <a href={whatsappUrl} target="_blank" rel="noreferrer">WhatsApp al {whatsappDisplay}</a>.</p>
              <a className="button button-primary" href={googleCalendarLink({ preferredDay: selectedDate, preferredTime: selectedTime, meetingMode: meetingMode === 'presencial' ? 'Presencial en la oficina' : 'Virtual por Google Meet' }, confirmationId, contactEmail)} target="_blank" rel="noreferrer">Agregar a Google Calendar <CalendarDays size={18} aria-hidden="true" /></a>
              <div className="booking-optional-invitation">
                <h3>¿Querés contarle algo de la obra?</h3>
                <p>Podés sumar una idea, la ubicación o un enlace a tus planos. Es opcional.</p>
                <button type="button" className="booking-text-button" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}>{detailsOpen ? 'Ocultar detalles' : 'Agregar información del proyecto'}<ArrowRight size={17} aria-hidden="true" /></button>
              </div>
              {detailsOpen && <form className="booking-step booking-optional-form" onSubmit={saveDetails}>
                <div className="field-row"><label>Tipo de proyecto (opcional)<select value={details.projectType} onChange={(event) => updateDetail('projectType', event.target.value)}><option value="">Sin definir</option>{projectTypes.map((type) => <option key={type}>{type}</option>)}</select></label><label>Ciudad (opcional)<select value={details.city} onChange={(event) => updateDetail('city', event.target.value)}><option value="">Sin definir</option><option>Comodoro Rivadavia</option><option>Rada Tilly</option><option>Otra localidad</option></select></label></div>
                <label>Dirección de la obra (opcional)<input autoComplete="street-address" value={details.address} onChange={(event) => updateDetail('address', event.target.value)} /></label>
                <label>¿Qué querés construir o resolver? (opcional)<textarea rows={4} maxLength={4000} value={details.projectDetail} onChange={(event) => updateDetail('projectDetail', event.target.value)} placeholder="Contanos lo que tengas definido hasta ahora." /></label>
                <div className="field-row"><label>Estado del proyecto (opcional)<select value={details.stage} onChange={(event) => updateDetail('stage', event.target.value)}><option value="">Sin definir</option>{projectStages.map((stage) => <option key={stage}>{stage}</option>)}</select></label><label>Presupuesto aproximado (opcional)<input value={details.budget} onChange={(event) => updateDetail('budget', event.target.value)} placeholder="Si ya tenés una idea" /></label></div>
                <label>Enlace a fotos o planos (opcional)<input type="url" value={details.materialLink} onChange={(event) => updateDetail('materialLink', event.target.value)} placeholder="Enlace de Google Drive u otro servicio" /></label>
                <button className="button button-primary" type="submit" disabled={savingDetails}>{savingDetails ? 'Guardando detalles…' : 'Guardar detalles'}<ArrowRight size={18} aria-hidden="true" /></button>
                {detailsError && <p className="booking-submit-error" role="alert">{detailsError}</p>}
                {detailsSaved && <p className="booking-details-feedback" role="status">Los detalles quedaron guardados junto con tu solicitud.</p>}
              </form>}
              <div className="booking-end-actions"><a href="/">Volver al sitio</a><a href="/agendar">Solicitar otra consulta</a></div>
            </div>
          ) : (
            <>
              <h2 id="booking-title">Elegí tu horario.</h2>
              <p className="booking-lead">45 minutos con Gustavo. Presencial en Ramos Mejía 298 o por Google Meet.</p>
              <div className="booking-upcoming" aria-label="Próximos horarios disponibles">
                {!availabilityReady && (!availabilityError || availabilityLoading) && <p role="status">Consultando horarios…</p>}
                {availabilityFailed && <button type="button" className="booking-text-button booking-retry" onClick={() => void refreshAvailability()}>Volver a consultar horarios</button>}
                {upcomingSlots.map((slot) => <button type="button" key={`${slot.date}-${slot.time}`} aria-pressed={selectedDate === slot.date && selectedTime === slot.time} onClick={() => { setSelectedDate(slot.date); setMonth(slot.date.slice(0, 7)); setSelectedTime(slot.time); setError(''); }}>
                  <CalendarDays size={20} aria-hidden="true" /><span>{formatAppointmentDate(slot.date)}<strong>{slot.time} h</strong></span><ArrowRight size={18} aria-hidden="true" />
                </button>)}
              </div>
              {upcomingSlots.length > 0 && <>
                <button type="button" className="booking-text-button" aria-expanded={showCalendar} aria-controls={showCalendar ? 'booking-full-calendar' : undefined} onClick={() => setShowCalendar(!showCalendar)}>{showCalendar ? 'Ocultar calendario' : 'Ver más días y horarios'}<CalendarDays size={17} aria-hidden="true" /></button>
                <small className="booking-zone">Hora de Argentina (UTC−3)</small>
              </>}
              <div className="booking-alternative">
                {availabilityFailed ? <strong role="alert">No pudimos consultar los horarios.</strong> : noUpcomingSlots ? <strong role="status">No hay turnos disponibles por ahora.</strong> : <strong>¿No te sirven estos horarios?</strong>}
                <a href={scheduleWhatsAppUrl} target="_blank" rel="noreferrer" onClick={() => trackWhatsAppClick('horarios')}><MessageCircle size={18} aria-hidden="true" /> Coordinar otro horario por WhatsApp</a>
              </div>
              {upcomingSlots.length > 0 && showCalendar && <div id="booking-full-calendar" className="booking-calendar-layout">
                <div className="booking-calendar">
                  <p className="booking-calendar-hours">Lunes, miércoles y viernes · 09:00 o 11:00</p>
                  <div className="booking-month"><h3 aria-live="polite">{monthLabel}</h3><div><button type="button" aria-label="Mes anterior" disabled={!month || month <= today.slice(0, 7)} onClick={() => changeMonth(-1)}><ChevronLeft size={20} /></button><button type="button" aria-label="Mes siguiente" disabled={!month || month >= lastBookingMonth()} onClick={() => changeMonth(1)}><ChevronRight size={20} /></button></div></div>
                  <div className="booking-calendar-grid"><span aria-label="Lunes">L</span><span aria-label="Martes">M</span><span aria-label="Miércoles">M</span><span aria-label="Jueves">J</span><span aria-label="Viernes">V</span><span aria-label="Sábado">S</span><span aria-label="Domingo">D</span>
                    {dates.map((date, index) => date ? <button type="button" key={date} disabled={!availabilityReady || !availableTimes(date, booked).length} aria-label={formatAppointmentDate(date)} aria-pressed={selectedDate === date} className={selectedDate === date ? 'is-selected' : ''} onClick={() => { setSelectedDate(date); setSelectedTime(''); setError(''); }}>{Number(date.slice(-2))}</button> : <span key={`empty-${index}`} />)}
                  </div>
                  <small className="booking-zone">Hora de Argentina (UTC−3)</small>
                </div>
                <div className="booking-times"><h3>{!availabilityReady ? 'Consultando horarios…' : selectedDate ? formatAppointmentDate(selectedDate) : 'Elegí un día'}</h3><p>Horarios disponibles</p>{times.map((time) => <button key={time} type="button" aria-pressed={selectedTime === time} className={selectedTime === time ? 'is-selected' : ''} onClick={() => { setSelectedTime(time); setError(''); }}><Clock3 size={16} aria-hidden="true" />{time}<ArrowRight size={16} aria-hidden="true" /></button>)}<small>45 minutos por consulta</small></div>
              </div>}
              {error && <p role="alert" className="booking-submit-error">{error}</p>}
              {selectedTime ? <form className="booking-contact-form booking-step" onSubmit={submitRequest}>
                <h3 ref={contactHeading} tabIndex={-1}>Tus datos para la consulta</h3>
                <p className="booking-selection">{formatAppointmentDate(selectedDate)} · {selectedTime}<button type="button" onClick={() => setSelectedTime('')}>Cambiar</button></p>
                <fieldset className="booking-meeting-mode">
                  <legend>¿Cómo preferís la consulta?</legend>
                  <div className="booking-meeting-options">
                    <label className={`booking-meeting-option ${meetingMode === 'presencial' ? 'is-selected' : ''}`}>
                      <input type="radio" name="meetingMode" value="presencial" required checked={meetingMode === 'presencial'} onChange={() => setMeetingMode('presencial')} />
                      <span><strong><MapPin size={17} aria-hidden="true" />Presencial</strong><small>{officeAddress}</small></span>
                    </label>
                    <label className={`booking-meeting-option ${meetingMode === 'virtual' ? 'is-selected' : ''}`}>
                      <input type="radio" name="meetingMode" value="virtual" required checked={meetingMode === 'virtual'} onChange={() => setMeetingMode('virtual')} />
                      <span><strong><Video size={17} aria-hidden="true" />Virtual</strong><small>Por Google Meet</small></span>
                    </label>
                  </div>
                  {meetingMode === 'presencial' && <a className="booking-office-map" href={officeMapUrl} target="_blank" rel="noreferrer">Ver cómo llegar a la oficina<ArrowRight size={15} aria-hidden="true" /></a>}
                </fieldset>
                <div className="field-row"><label>Nombre<input required autoComplete="given-name" maxLength={80} value={contact.firstName} onChange={(event) => setContact({ ...contact, firstName: event.target.value })} /></label><label>Apellido<input required autoComplete="family-name" maxLength={80} value={contact.lastName} onChange={(event) => setContact({ ...contact, lastName: event.target.value })} /></label></div>
                <label>Email<input type="email" required autoComplete="email" maxLength={254} value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} placeholder="Para coordinar la consulta" /></label>
                <label>WhatsApp (opcional)<input type="tel" autoComplete="tel" maxLength={80} value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })} /></label>
                <label className="booking-consent"><input type="checkbox" required checked={acceptedPrivacy} onChange={(event) => setAcceptedPrivacy(event.target.checked)} /><span>Acepto que GMP Obras guarde estos datos para contactarme y coordinar esta consulta.</span></label>
                <small>La información del proyecto es opcional y podés agregarla después de enviar la solicitud.</small>
                <button type="submit" className="button button-primary" disabled={preview || submitting || !availabilityReady}>{preview ? 'Reserva desactivada en esta vista previa' : submitting ? 'Reservando consulta…' : 'Reservar consulta'}<ArrowRight size={18} aria-hidden="true" /></button>
              </form> : null}
            </>
          )}
        </section>
      </div>
      {!thankYou && <>
        <section className="booking-explained" aria-labelledby="booking-explained-title">
          <h2 id="booking-explained-title">¿Qué vemos en la consulta?</h2>
          <ol className="booking-consultation-map" aria-label="Recorrido de la consulta">
            <li><span className="booking-map-icon"><Lightbulb size={25} aria-hidden="true" /></span><div><span className="booking-map-number" aria-hidden="true">01</span><h3>Tu idea</h3><p>Qué querés construir y qué necesitás. Podés venir aunque todavía no tengas planos.</p></div></li>
            <li><span className="booking-map-icon"><MapPin size={25} aria-hidden="true" /></span><div><span className="booking-map-number" aria-hidden="true">02</span><h3>El lugar y la etapa</h3><p>Dónde sería la obra y qué tenés definido: terreno, planos o una obra iniciada.</p></div></li>
            <li><span className="booking-map-icon"><House size={25} aria-hidden="true" /></span><div><span className="booking-map-number" aria-hidden="true">03</span><h3>Modelo de vivienda</h3><p>Si querés una casa, vemos modelos, ambientes y distribución según tus necesidades.</p></div></li>
            <li><span className="booking-map-icon"><Wallet size={25} aria-hidden="true" /></span><div><span className="booking-map-number" aria-hidden="true">04</span><h3>Posibilidad de financiación</h3><p>Conversamos sobre tu inversión y la posibilidad de financiación para tu proyecto.</p></div></li>
            <li><span className="booking-map-icon"><FileText size={25} aria-hidden="true" /></span><div><span className="booking-map-number" aria-hidden="true">05</span><h3>Presupuesto y próximos pasos</h3><p>Definimos el alcance y la información necesaria para preparar el presupuesto.</p></div></li>
          </ol>
          <p className="booking-budget-summary"><strong>Presupuestos en 72 horas</strong><span>Después de la consulta.</span></p>
        </section>
        <section className="booking-evidence" aria-labelledby="booking-evidence-title">
          <div className="booking-evidence-heading"><p className="section-kicker">Obras y experiencias reales</p><h2 id="booking-evidence-title">Conocé nuestras obras.</h2><p>Fotos, etapas y testimonios de cada proyecto.</p></div>
          <div className="projects-page-grid"><ProjectCards nested /></div>
        </section>
        <section className="booking-faq" aria-labelledby="booking-faq-title">
          <div className="booking-faq-heading"><p className="section-kicker">Preguntas frecuentes</p><h2 id="booking-faq-title">Antes de tu consulta.</h2><p>Respuestas sobre precios, presupuesto y cómo empezar tu obra.</p></div>
          <FaqList items={bookingFaqs} showLinks={false} />
          <div className="booking-faq-closing"><p>Conversá con Gustavo sobre tu proyecto.</p><span>La consulta inicial no tiene costo.</span><a className="button button-primary" href="#elegir-turno" onClick={() => { setSelectedTime(''); setShowCalendar(true); }}>Agendar horario<ArrowRight size={18} aria-hidden="true" /></a></div>
        </section>
        <SiteFooter />
      </>}
    </main>
  );
}
