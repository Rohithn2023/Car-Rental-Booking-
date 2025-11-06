import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { 
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
  getFirestore, doc, setDoc, getDoc, getDocs, updateDoc, addDoc, collection, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ---------------- Firebase Config ----------------
const firebaseConfig = {
  apiKey: "AIzaSyBBuE92eVSMBQ3lY5gRgQAAASclkqUgVVo",
  authDomain: "carbooking-bf0ca.firebaseapp.com",
  projectId: "carbooking-bf0ca",
  storageBucket: "carbooking-bf0ca.appspot.com",
  messagingSenderId: "1008088582224",
  appId: "1:1008088582224:web:391398f8cb452c94e16955"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
const ADMIN_EMAIL = "admincar@gmail.com";
const ADMIN_PASSWORD = "123456";

// ---------------- UI Update Functions ----------------
function updateUIAfterLogin() {
  const authLinks = document.getElementById("authLinks");
  const logoutBtn = document.getElementById("logoutBtn");

  if (authLinks && logoutBtn) {
    authLinks.classList.add("d-none");      // hide sign in/up
    logoutBtn.classList.remove("d-none");   // show logout
  }
}

function updateUIAfterLogout() {
  const authLinks = document.getElementById("authLinks");
  const logoutBtn = document.getElementById("logoutBtn");

  if (authLinks && logoutBtn) {
    authLinks.classList.remove("d-none");   // show sign in/up
    logoutBtn.classList.add("d-none");      // hide logout
  }
}


// ---------------- Section Management ----------------
window.showSection = (id) => {
  // Restrict "services" for only logged-in users
  if (id === "services" && !currentUser) {
    showToast("⚠️ Please login to continue", "warning");
    showSection("login");
    return;
  }

  // Hide all sections first
  ["home","about","services","contact","login","register","dashboard"].forEach(s => {
    const el = document.getElementById(s);
    if (el) el.style.display = "none";
  });

  // Show target section
  const target = document.getElementById(id);
  if (target) target.style.display = "block";
};

window.showLoginForm = () => showSection("login");
window.showRegisterForm = () => showSection("register");

// ---------------- Toast Helper ----------------
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toastId = "toast" + Date.now();
  const toast = document.createElement("div");
  toast.className = `toast align-items-center text-bg-${type} border-0`;
  toast.id = toastId;
  toast.setAttribute("role", "alert");
  toast.setAttribute("aria-live", "assertive");
  toast.setAttribute("aria-atomic", "true");
  toast.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${message}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(toast);

  const bsToast = new bootstrap.Toast(toast, { delay: 4000 });
  bsToast.show();

  // Remove toast after hidden
  toast.addEventListener("hidden.bs.toast", () => toast.remove());
}

// ---------------- User Login ----------------
window.login = async () => {
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;
  const role = document.getElementById("loginRole").value;

  try {
    // Admin direct check
    if (role === "admin" && email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      window.location.href = "admindash.html";
      return;
    }

    // Firebase login attempt
    const userCred = await signInWithEmailAndPassword(auth, email, password);
    const userDoc = await getDoc(doc(db, "users", userCred.user.uid));

    if (!userDoc.exists()) {
      // Immediately sign out if no profile
      await signOut(auth);
      showToast("❌ No profile found", "danger");
      return;
    }

    const userData = userDoc.data();

    // 🚨 Role validation first
    if (userData.role !== role) {
      await signOut(auth); // prevent session if wrong role
      showToast("❌ Incorrect role selected", "danger");
      return;
    }

    // Dealer approval check
    if (role === "dealer" && userData.status === "pending") {
      await signOut(auth); // logout until approved
      showToast("⏳ Dealer approval pending", "warning");
      return;
    }

    // Save logged user
    currentUser = { uid: userCred.user.uid, ...userData };
    localStorage.setItem("userId", userCred.user.uid);
    localStorage.setItem("userName", userData.name);
    localStorage.setItem("userEmail", userData.email);

    const userNameEl = document.getElementById("userName");
    if (userNameEl) userNameEl.innerText = userData.name;

    updateUIAfterLogin();

    // Redirect by role
    if (role === "dealer") {
      window.location.href = "dealer.html";
    } else {
      showSection("services");
      await loadCarsInServices();
    }

    showToast(`👋 Welcome back, ${userData.name}`, "success");

  } catch (err) {
    showToast("⚠️ Login failed: " + err.message, "danger");
  }
};

// ---------------- User Registration ----------------
window.register = async () => {
  const name = document.getElementById("regName").value;
  const email = document.getElementById("regEmail").value;
  const password = document.getElementById("regPassword").value;
  const role = document.getElementById("regRole").value;

  if (!name || !email || !password) {
    showToast("⚠️ Please fill all fields", "warning");
    return;
  }

  try {
    // Firebase register
    const userCred = await createUserWithEmailAndPassword(auth, email, password);

    await setDoc(doc(db, "users", userCred.user.uid), {
      name,
      email,
      role,
      status: role === "dealer" ? "pending" : "approved",
      createdAt: serverTimestamp()
    });

    showToast("✅ Registered successfully! Please login.", "success");
    showLoginForm();
  } catch (err) {
    if (err.code === "auth/email-already-in-use") {
      showToast("⚠️ Email already exists. Try login.", "warning");
    } else {
      showToast("❌ " + err.message, "danger");
    }
  }
};

// ---------------- Logout ----------------
window.logout = () => {
  signOut(auth).then(() => {
    // Hide dashboard if visible
    const dash = document.getElementById("dashboard");
    if (dash) dash.style.display = "none";

    // Update UI after logout
    updateUIAfterLogout();

    showSection("home");
    currentUser = null;
    localStorage.clear();

    showToast("👋 Logged out successfully", "info");
  });
};
// ---------------- Load Cars ----------------
window.loadCarsInServices = async () => {
  const list = document.getElementById("servicesCarsList");
  if (!list) return;

  list.innerHTML = "";
  try {
    const snapshot = await getDocs(collection(db, "cars"));
    if (snapshot.empty) {
      list.innerHTML = `<div class="alert alert-warning">No cars available.</div>`;
      return;
    }

    const currentUserId = localStorage.getItem("userId");

    snapshot.forEach(d => {
      const car = d.data();
      const id = d.id;
      const status = (car.status || "available").toLowerCase();

      // Car image (fallback if none found)
      const carImage = car.image || (car.images && car.images[0]) || "https://via.placeholder.com/300x180?text=No+Image";

      // Build card HTML
      let overlay = "";
      let buttons = "";

      if (status === "available") {
        buttons = `
          <button class="btn btn-primary w-100 mt-2" onclick="bookCar('${id}')">
            <i class="bi bi-calendar-check me-2"></i> Book Now
          </button>
        `;
      }
      else if (status === "booked") {
        overlay = `
          <div class="position-absolute top-0 start-0 w-100 h-100 bg-dark bg-opacity-50 d-flex align-items-center justify-content-center rounded">
            <span class="badge bg-danger fs-5 px-3 py-2 shadow">Booked</span>
          </div>
        `;

        if (car.bookedBy && car.bookedBy.userId === currentUserId) {
          buttons = `<span class="badge bg-success w-100 py-2 fs-6">✅ You booked this car</span>`;
        } else {
          buttons = `<button class="btn btn-secondary w-100 mt-2" disabled>
                       <i class="bi bi-lock-fill me-2"></i> Not Available
                     </button>`;
        }
      }
      else if (status === "reserved") {
        overlay = `
          <div class="position-absolute top-0 start-0 w-100 h-100 bg-dark bg-opacity-25 d-flex align-items-center justify-content-center rounded">
            <span class="badge bg-warning text-dark fs-5 px-3 py-2 shadow">Reserved</span>
          </div>
        `;
        buttons = `<span class="badge bg-warning text-dark w-100 py-2 fs-6">⏳ Reserved</span>`;
      }

      list.innerHTML += `
        <div class="col-md-4 mb-4">
          <div class="card shadow-sm h-100 position-relative">
            <div class="position-relative">
              <img src="${carImage}" class="card-img-top" alt="${car.name || 'Car'}">
              ${overlay}
            </div>
            <div class="card-body">
              <h5 class="card-title">${car.name || ''}</h5>
              <p class="card-text">Model: ${car.model || ''}</p>
              <p class="card-text fw-bold text-primary">Daily Rate: ₹${car.price || ''}</p>
              ${buttons}
            </div>
          </div>
        </div>
      `;
    });

  } catch (err) {
    console.error(err);
    list.innerHTML = `<div class="alert alert-danger">Error loading cars.</div>`;
  }
};


// ---------------- Book Car ----------------
window.bookCar = async (carId) => {
  const userId = localStorage.getItem("userId");
  const userName = localStorage.getItem("userName");
  const userEmail = localStorage.getItem("userEmail");

  if (!userId) { 
    showToast("⚠️ Please login first", "warning"); 
    showSection("login"); 
    return; 
  }

  try {
    const carRef = doc(db, "cars", carId);
    const carSnap = await getDoc(carRef);
    if (!carSnap.exists()) { showToast("Car not found", "danger"); return; }
    const carData = carSnap.data();
    if (carData.status === "booked") { showToast("Already booked!", "warning"); return; }

    // ---------- Modal ----------
    const modalId = "bookingModal";
    const existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    const modal = document.createElement("div");
    modal.innerHTML = `
      <div class="modal fade" id="${modalId}" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header bg-primary text-white">
              <h5 class="modal-title">Book ${carData.name || "Car"}</h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <form id="bookingForm">
                <div class="mb-3">
                  <label class="form-label">Start Date</label>
                  <input type="date" class="form-control" id="startDateInput" required>
                </div>
                <div class="mb-3">
                  <label class="form-label">End Date</label>
                  <input type="date" class="form-control" id="endDateInput" required>
                </div>
                <div class="mb-3">
                  <label class="form-label">Payment Option</label>
                  <select class="form-select" id="paymentOption">
                    <option value="Online">Online</option>
                    <option value="Offline">Offline</option>
                  </select>
                </div>
              </form>
              <div class="alert alert-info small d-none" id="priceInfo"></div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button class="btn btn-success" id="confirmBookingBtn">Confirm</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const bookingModal = new bootstrap.Modal(document.getElementById(modalId));
    bookingModal.show();

    // Set minimum date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('startDateInput').min = today;
    document.getElementById('endDateInput').min = today;

    // Calculate price when dates change
    const startDateInput = document.getElementById('startDateInput');
    const endDateInput = document.getElementById('endDateInput');
    const priceInfo = document.getElementById('priceInfo');
    
    const calculatePrice = () => {
      if (startDateInput.value && endDateInput.value) {
        const start = new Date(startDateInput.value);
        const end = new Date(endDateInput.value);
        
        if (end < start) {
          priceInfo.textContent = "End date must be after start date";
          priceInfo.classList.remove('d-none');
          priceInfo.classList.remove('alert-info');
          priceInfo.classList.add('alert-danger');
          return;
        }
        
        const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
        const totalPrice = days * carData.price;
        
        priceInfo.innerHTML = `
          <strong>Booking Summary:</strong><br>
          Days: ${days}<br>
          Price per day: ₹${carData.price}<br>
          <strong>Total: ₹${totalPrice}</strong>
        `;
        priceInfo.classList.remove('d-none');
        priceInfo.classList.remove('alert-danger');
        priceInfo.classList.add('alert-info');
      }
    };
    
    startDateInput.addEventListener('change', calculatePrice);
    endDateInput.addEventListener('change', calculatePrice);

    // Confirm booking button
    document.getElementById('confirmBookingBtn').addEventListener('click', async () => {
      const startDate = startDateInput.value;
      const endDate = endDateInput.value;
      const paymentOption = document.getElementById('paymentOption').value;
      
      if (!startDate || !endDate) {
        showToast("Please select both dates", "warning");
        return;
      }
      
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if (end < start) {
        showToast("End date must be after start date", "warning");
        return;
      }
      
      const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
      const totalPrice = days * carData.price;
      
      try {
        // Update car status
        await updateDoc(carRef, {
          status: "booked",
          bookedBy: {
            userId: userId,
            userName: userName,
            userEmail: userEmail,
            startDate: startDate,
            endDate: endDate,
            totalPrice: totalPrice,
            paymentOption: paymentOption,
            bookedAt: serverTimestamp()
          }
        });
        
        // Create booking record
        await addDoc(collection(db, "bookings"), {
          carId: carId,
          carName: carData.name,
          carModel: carData.model,
          userId: userId,
          userName: userName,
          userEmail: userEmail,
          startDate: startDate,
          endDate: endDate,
          days: days,
          pricePerDay: carData.price,
          totalPrice: totalPrice,
          paymentOption: paymentOption,
          status: "confirmed",
          bookedAt: serverTimestamp()
        });
        
        bookingModal.hide();
        showToast("✅ Car booked successfully!", "success");
        loadCarsInServices();
      } catch (error) {
        console.error("Booking error:", error);
        showToast("Booking failed: " + error.message, "danger");
      }
    });

  } catch (err) {
    console.error(err);
    showToast("Error: " + err.message, "danger");
  }
};

// ---------------- Auth State Listener ----------------
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const docSnap = await getDoc(doc(db, "users", user.uid));
      if (docSnap.exists()) {
        const userData = docSnap.data();
        currentUser = { uid: user.uid, ...userData };
        localStorage.setItem("userId", user.uid);
        localStorage.setItem("userName", userData.name);
        localStorage.setItem("userEmail", userData.email);

        const userNameEl = document.getElementById("userName");
        if (userNameEl) userNameEl.innerText = userData.name;

        // Update UI after auth state change
        updateUIAfterLogin();

        if (window.location.pathname.endsWith("index.html") || window.location.pathname === "/") {
          showSection("services");
          await loadCarsInServices();
        }
      }
    } catch (err) {
      console.error("Error getting user data:", err);
    }
  } else {
    // Update UI after auth state change
    updateUIAfterLogout();
    
    if (window.location.pathname.endsWith("index.html") || window.location.pathname === "/") {
      showSection("home");
    }
  }
});
document.getElementById("contactForm").addEventListener("submit", function(e) {
  e.preventDefault(); // Prevent actual form submission
  document.getElementById("successMsg").classList.remove("d-none"); // Show success alert
  document.getElementById("contactForm").reset(); // Clear form fields

  // Auto-hide success message after 4 seconds
  setTimeout(() => {
    document.getElementById("successMsg").classList.add("d-none");
  }, 4000);
});

// Initialize page - Wait for DOM to be fully loaded
document.addEventListener("DOMContentLoaded", () => {
  showSection("home");
  
  // Check if user was previously logged in
  const userId = localStorage.getItem("userId");
  if (userId) {
    const userNameEl = document.getElementById("userName");
    if (userNameEl) userNameEl.innerText = localStorage.getItem("userName") || "User";
    
    // Update UI if user is logged in
    updateUIAfterLogin();
  }
});