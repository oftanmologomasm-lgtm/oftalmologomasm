const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const STORAGE = {
  appointments: "visionmed_appointments",
  theme: "visionmed_theme",
  patient: "visionmed_patient",
  availability: "visionmed_availability"
};

const defaultTimes = ["08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "15:00", "15:30", "16:00", "16:30", "17:00"];
const state = {
  currentStep: 0,
  calendarDate: new Date(),
  selectedDate: null,
  selectedTime: null,
  patient: {},
  appointments: loadJSON(STORAGE.appointments, []),
  availability: loadJSON(STORAGE.availability, {})
};

function loadJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function toISODate(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return copy.toISOString().slice(0, 10);
}

function formatDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

function initLoader() {
  window.addEventListener("load", () => {
    setTimeout(() => $("#loader").classList.add("hidden"), 420);
  });
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE.theme);
  if (saved === "dark") document.body.classList.add("dark");

  $("#themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dark");
    localStorage.setItem(STORAGE.theme, document.body.classList.contains("dark") ? "dark" : "light");
  });
}

function initNavigation() {
  const nav = $("#nav");
  const toggle = $("#menuToggle");

  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    document.body.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  });

  $$(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      document.body.classList.remove("nav-open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });

  const sections = ["inicio", "especialidades", "nosotros", "turnos", "contacto"].map((id) => $(`#${id}`));
  window.addEventListener("scroll", () => {
    let current = null;
    sections.forEach((section) => {
      if (section && section.getBoundingClientRect().top <= 110) current = section;
    });
    if (!current) return;
    $$(".nav-link").forEach((link) => {
      link.classList.toggle("active", link.getAttribute("href") === `#${current.id}`);
    });
  });
}

function initReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.14 });

  $$(".fade-in").forEach((item) => observer.observe(item));
}

function initPatientForm() {
  const savedPatient = loadJSON(STORAGE.patient, null);
  if (savedPatient) {
    Object.entries(savedPatient).forEach(([key, value]) => {
      const input = $(`#${key}`);
      if (input) input.value = value;
    });
  }

  $("#patientForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validatePatientForm()) return;

    state.patient = {
      patientName: $("#patientName").value.trim(),
      patientEmail: $("#patientEmail").value.trim(),
      patientPhone: $("#patientPhone").value.trim(),
      patientDni: $("#patientDni").value.trim(),
      patientMotivo: $("#patientMotivo").value
    };

    saveJSON(STORAGE.patient, state.patient);
    goToStep(1);
  });
}

function validatePatientForm() {
  let valid = true;
  const fields = [
    ["patientName", (v) => v.length >= 3, "Ingresá nombre y apellido."],
    ["patientEmail", (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Ingresá un email válido."],
    ["patientPhone", (v) => v.replace(/\D/g, "").length >= 7, "Ingresá un teléfono válido."],
    ["patientDni", (v) => /^\d{7,10}$/.test(v), "Ingresá un DNI válido."],
    ["patientMotivo", (v) => Boolean(v), "Seleccioná una especialidad."]
  ];

  fields.forEach(([id, test, message]) => {
    const field = $(`#${id}`);
    const error = field.parentElement.querySelector(".error");
    const ok = test(field.value.trim());
    error.textContent = ok ? "" : message;
    field.setAttribute("aria-invalid", String(!ok));
    if (!ok) valid = false;
  });

  return valid;
}

function goToStep(step) {
  state.currentStep = step;
  $$(".wizard-panel").forEach((panel) => panel.classList.toggle("active", Number(panel.dataset.panel) === step));
  $$(".wizard-step").forEach((button) => button.classList.toggle("active", Number(button.dataset.step) === Math.min(step, 3)));

  if (step === 1) renderCalendar();
  if (step === 2) renderTimes();
  if (step === 3) renderSummary();
}

function initWizardButtons() {
  $$(".wizard-step").forEach((button) => {
    button.addEventListener("click", () => {
      const requested = Number(button.dataset.step);
      if (requested === 0) goToStep(0);
      if (requested === 1 && validatePatientForm()) goToStep(1);
      if (requested === 2 && state.selectedDate) goToStep(2);
      if (requested === 3 && state.selectedTime) goToStep(3);
    });
  });

  $("#btnConfirmTime").addEventListener("click", () => {
    if (state.selectedTime) goToStep(3);
  });

  $("#btnFinalConfirm").addEventListener("click", finalizeAppointment);
  $("#newAppointment").addEventListener("click", resetAppointmentWizard);
}

function initCalendarControls() {
  $("#prevMonth").addEventListener("click", () => {
    state.calendarDate.setMonth(state.calendarDate.getMonth() - 1);
    renderCalendar();
  });

  $("#nextMonth").addEventListener("click", () => {
    state.calendarDate.setMonth(state.calendarDate.getMonth() + 1);
    renderCalendar();
  });
}

function renderCalendar() {
  const grid = $("#calGrid");
  const year = state.calendarDate.getFullYear();
  const month = state.calendarDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  $("#monthYear").textContent = state.calendarDate.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  grid.innerHTML = "";

  for (let i = 0; i < startOffset; i++) {
    const empty = document.createElement("span");
    empty.className = "day-cell empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= lastDay.getDate(); day++) {
    const date = new Date(year, month, day);
    const iso = toISODate(date);
    const isPast = date < today;
    const isSunday = date.getDay() === 0;
    const availableCount = getAvailableTimes(iso).length;
    const button = document.createElement("button");
    button.className = "day-cell";
    button.type = "button";
    button.innerHTML = `<strong>${day}</strong><small>${availableCount} turnos</small>`;

    if (isPast || isSunday || availableCount === 0) button.classList.add("disabled");
    if (state.selectedDate === iso) button.classList.add("selected");

    button.addEventListener("click", () => {
      if (button.classList.contains("disabled")) return;
      state.selectedDate = iso;
      state.selectedTime = null;
      renderCalendar();
      goToStep(2);
    });

    grid.appendChild(button);
  }
}

function getTimesForDate(iso) {
  return state.availability[iso]?.length ? state.availability[iso] : defaultTimes;
}

function getAvailableTimes(iso) {
  const booked = new Set(state.appointments.filter((item) => item.date === iso && item.status !== "cancelled").map((item) => item.time));
  return getTimesForDate(iso).filter((time) => !booked.has(time));
}

function renderTimes() {
  const grid = $("#timeGrid");
  const iso = state.selectedDate;
  const booked = new Set(state.appointments.filter((item) => item.date === iso && item.status !== "cancelled").map((item) => item.time));
  $("#timePanelTitle").textContent = iso ? `Horarios para ${formatDate(iso)}` : "Horarios disponibles";
  grid.innerHTML = "";

  getTimesForDate(iso).forEach((time) => {
    const button = document.createElement("button");
    const busy = booked.has(time);
    button.type = "button";
    button.className = `time-slot${busy ? " busy" : ""}${state.selectedTime === time ? " selected" : ""}`;
    button.textContent = busy ? `${time} ocupado` : time;
    button.disabled = busy;
    button.addEventListener("click", () => {
      state.selectedTime = time;
      $("#btnConfirmTime").disabled = false;
      renderTimes();
    });
    grid.appendChild(button);
  });

  $("#btnConfirmTime").disabled = !state.selectedTime;
}

function renderSummary() {
  $("#confirmSummary").innerHTML = summaryMarkup({
    "Nombre": state.patient.patientName,
    "Email": state.patient.patientEmail,
    "DNI": state.patient.patientDni,
    "Especialidad": state.patient.patientMotivo,
    "Fecha": formatDate(state.selectedDate),
    "Hora": state.selectedTime
  });
}

function summaryMarkup(rows) {
  return Object.entries(rows).map(([label, value]) => `
    <div class="summary-row">
      <span>${label}</span>
      <span>${value}</span>
    </div>
  `).join("");
}

function finalizeAppointment() {
  const conflict = state.appointments.some((item) => item.date === state.selectedDate && item.time === state.selectedTime && item.status !== "cancelled");
  if (conflict) {
    alert("Ese horario acaba de ser reservado. Elegí otro horario disponible.");
    goToStep(2);
    return;
  }

  const appointment = {
    id: `VM-${Date.now().toString(36).toUpperCase()}`,
    name: state.patient.patientName,
    email: state.patient.patientEmail,
    phone: state.patient.patientPhone,
    dni: state.patient.patientDni,
    specialty: state.patient.patientMotivo,
    date: state.selectedDate,
    time: state.selectedTime,
    status: "pending",
    createdAt: new Date().toISOString()
  };

  state.appointments.push(appointment);
  saveJSON(STORAGE.appointments, state.appointments);
  $("#successDetail").innerHTML = summaryMarkup({
    "Código": appointment.id,
    "Paciente": appointment.name,
    "Especialidad": appointment.specialty,
    "Fecha": formatDate(appointment.date),
    "Hora": appointment.time,
    "Estado": "Pendiente de asistencia"
  });
  goToStep(4);
  renderAdmin();
}

function resetAppointmentWizard() {
  state.selectedDate = null;
  state.selectedTime = null;
  goToStep(0);
  $("#patientForm").reset();
  localStorage.removeItem(STORAGE.patient);
}

function initAdmin() {
  $("#adminLogin").addEventListener("submit", (event) => {
    event.preventDefault();
    const email = $("#adminEmail").value.trim();
    const password = $("#adminPassword").value;
    if (email !== "admin@consultorio.com" || password !== "admin123") {
      $("#adminError").textContent = "Credenciales incorrectas.";
      return;
    }
    $("#adminError").textContent = "";
    $("#adminLogin").classList.add("hidden");
    $("#adminDashboard").classList.remove("hidden");
    renderAdmin();
  });

  $("#adminLogout").addEventListener("click", () => {
    $("#adminDashboard").classList.add("hidden");
    $("#adminLogin").classList.remove("hidden");
  });

  $("#adminSearch").addEventListener("input", renderAdmin);
  $("#addAvailability").addEventListener("click", addAvailability);
}

function renderAdmin() {
  const table = $("#appointmentsTable");
  if (!table) return;

  const query = $("#adminSearch")?.value.toLowerCase().trim() ?? "";
  const filtered = state.appointments.filter((item) => {
    const haystack = `${item.name} ${item.dni} ${item.specialty}`.toLowerCase();
    return haystack.includes(query);
  });

  table.innerHTML = filtered.length ? filtered.map((item) => `
    <tr>
      <td>${item.name}<br><small>${item.email}</small></td>
      <td>${item.dni}</td>
      <td>${item.specialty}</td>
      <td>${formatDate(item.date)}</td>
      <td>${item.time}</td>
      <td><span class="status ${item.status}">${statusLabel(item.status)}</span></td>
      <td>
        <div class="row-actions">
          <button type="button" data-action="confirmed" data-id="${item.id}">Asistió</button>
          <button type="button" data-action="cancelled" data-id="${item.id}">Cancelar</button>
        </div>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="7">No hay turnos para mostrar.</td></tr>`;

  table.querySelectorAll("button[data-action]").forEach((button) => {
    button.addEventListener("click", () => updateAppointmentStatus(button.dataset.id, button.dataset.action));
  });

  $("#statTotal").textContent = state.appointments.length;
  $("#statConfirmed").textContent = state.appointments.filter((item) => item.status === "confirmed").length;
  $("#statPending").textContent = state.appointments.filter((item) => item.status === "pending").length;
  $("#statCancelled").textContent = state.appointments.filter((item) => item.status === "cancelled").length;
}

function statusLabel(status) {
  return {
    pending: "Pendiente",
    confirmed: "Confirmado",
    cancelled: "Cancelado"
  }[status] ?? status;
}

function updateAppointmentStatus(id, status) {
  const appointment = state.appointments.find((item) => item.id === id);
  if (!appointment) return;
  appointment.status = status;
  saveJSON(STORAGE.appointments, state.appointments);
  renderAdmin();
  renderCalendar();
}

function addAvailability() {
  const time = $("#adminNewTime").value;
  if (!time) return;
  const iso = state.selectedDate || toISODate(new Date());
  const current = new Set(getTimesForDate(iso));
  current.add(time);
  state.availability[iso] = [...current].sort();
  saveJSON(STORAGE.availability, state.availability);
  $("#adminNewTime").value = "";
  renderCalendar();
  if (state.selectedDate === iso) renderTimes();
  alert(`Disponibilidad ${time} creada para ${formatDate(iso)}.`);
}

function initContactForm() {
  $("#contactForm").addEventListener("submit", (event) => {
    event.preventDefault();
    $("#contactFeedback").textContent = "Consulta enviada. El equipo de admisión se contactará pronto.";
    event.currentTarget.reset();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initLoader();
  initTheme();
  initNavigation();
  initReveal();
  initPatientForm();
  initWizardButtons();
  initCalendarControls();
  initAdmin();
  initContactForm();
  renderCalendar();
});
