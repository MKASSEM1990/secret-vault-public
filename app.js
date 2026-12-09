// الكود السري الافتراضي (يمكن تغييره من جوه الخزنة)
let VAULT_PIN = localStorage.getItem("vault_pin") || "2882022";
let db;
let idleTimer;

// 1. تهيئة قاعدة البيانات IndexedDB لتخزين الصور المشفرة بمساحة كبيرة
const request = indexedDB.open("SecretCoupleVaultDB", 1);

request.onupgradeneeded = (e) => {
  db = e.target.result;
  if (!db.objectStoreNames.contains("memories")) {
    db.createObjectStore("memories", { keyPath: "id", autoIncrement: true });
  }
};

request.onsuccess = (e) => {
  db = e.target.result;
};

// 2. منطق الآلة الحاسبة (التمويه)
const display = document.getElementById("calc-display");

function appendCalc(val) {
  if (display.value === "0" && val !== ".") {
    display.value = val;
  } else {
    display.value += val;
  }
}

function clearCalc() {
  display.value = "0";
}

function deleteLast() {
  display.value = display.value.slice(0, -1) || "0";
}

function calculate() {
  const input = display.value.trim();

  // التحقق هل الرقم المكتوب هو الباسورد السري؟
  if (input === VAULT_PIN) {
    clearCalc();
    openVault();
    return;
  }

  // لو مش الباسورد، اشتغل كآلة حاسبة طبيعية جداً
  try {
    const result = Function('"use strict";return (' + input + ')')();
    display.value = Number.isFinite(result) ? result : "Error";
  } catch {
    display.value = "Error";
  }
}

// 3. فتح وقفل الخزنة السرية
function openVault() {
  document.getElementById("calc-screen").classList.remove("active");
  document.getElementById("vault-screen").classList.add("active");
  document.title = "Vault";
  loadMemories();
  resetIdleTimer();
}

function lockVault() {
  document.getElementById("vault-screen").classList.remove("active");
  document.getElementById("calc-screen").classList.add("active");
  document.title = "Calculator";
  document.getElementById("gallery-grid").innerHTML = ""; // مسح الصور من الذاكرة فوراً
  closeModal();
  clearTimeout(idleTimer);
}

// قفل سريع بزرار ESC من الكيبورد
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") lockVault();
});

// قفل تلقائي بعد 45 ثانية من عدم الحركة
function resetIdleTimer() {
  clearTimeout(idleTimer);
  if (document.getElementById("vault-screen").classList.contains("active")) {
    idleTimer = setTimeout(() => {
      lockVault();
    }, 45000);
  }
}
["mousemove", "keypress", "click", "touchstart"].forEach((evt) =>
  document.addEventListener(evt, resetIdleTimer)
);

// 4. تشفير الصورة وحفظها
function saveEncryptedPhoto() {
  const fileInput = document.getElementById("image-input");
  const captionInput = document.getElementById("caption-input");
  const file = fileInput.files[0];

  if (!file) {
    alert("اختار صورة الأول!");
    return;
  }

  const reader = new FileReader();
  reader.onload = function (event) {
    const rawBase64 = event.target.result;

    // تشفير الصورة والكابشن باستخدام الباسورد السري كمفتاح AES
    const encryptedImage = CryptoJS.AES.encrypt(rawBase64, VAULT_PIN).toString();
    const encryptedCaption = CryptoJS.AES.encrypt(
      captionInput.value.trim() || "ذكرى خاصة ❤️",
      VAULT_PIN
    ).toString();

    const memoryRecord = {
      image: encryptedImage,
      caption: encryptedCaption,
      date: new Date().toLocaleDateString("ar-EG", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    };

    const tx = db.transaction("memories", "readwrite");
    tx.objectStore("memories").add(memoryRecord);

    tx.oncomplete = () => {
      fileInput.value = "";
      captionInput.value = "";
      loadMemories();
    };
  };

  reader.readAsDataURL(file);
}

// 5. فك تشفير الصور وعرضها جوه الخزنة
function loadMemories() {
  const grid = document.getElementById("gallery-grid");
  const emptyState = document.getElementById("empty-state");
  grid.innerHTML = "";

  const tx = db.transaction("memories", "readonly");
  const store = tx.objectStore("memories");
  const req = store.getAll();

  req.onsuccess = () => {
    const items = req.result;
    if (items.length === 0) {
      emptyState.style.display = "block";
      return;
    }

    emptyState.style.display = "none";

    items.reverse().forEach((item) => {
      try {
        // فك التشفير
        const decryptedImg = CryptoJS.AES.decrypt(item.image, VAULT_PIN).toString(
          CryptoJS.enc.Utf8
        );
        const decryptedCaption = CryptoJS.AES.decrypt(
          item.caption,
          VAULT_PIN
        ).toString(CryptoJS.enc.Utf8);

        if (!decryptedImg) return;

        const card = document.createElement("div");
        card.className = "photo-card";
        card.innerHTML = `
          <img src="${decryptedImg}" alt="Memory" />
          <div class="photo-info">
            <p>${decryptedCaption}</p>
            <div class="photo-meta">
              <span>${item.date}</span>
              <button class="delete-btn" onclick="deleteMemory(${item.id})">حذف</button>
            </div>
          </div>
        `;

        card.querySelector("img").onclick = () =>
          openModal(decryptedImg, decryptedCaption, item.date);

        grid.appendChild(card);
      } catch (err) {
        console.error("فشل فك التشفير", err);
      }
    });
  };
}

function deleteMemory(id) {
  if (!confirm("متأكد إنك عايز تمسح الذكرى دي نهائياً؟")) return;
  const tx = db.transaction("memories", "readwrite");
  tx.objectStore("memories").delete(id);
  tx.oncomplete = () => loadMemories();
}

// 6. تغيير الكود السري (مع إعادة تشفير كل الصور بالكود الجديد)
function changePin() {
  const newPin = prompt("اكتب الكود السري الجديد (أرقام فقط، مثلاً 2026):");
  if (!newPin || !/^\d{3,10}$/.test(newPin)) {
    alert("لازم الكود يكون أرقام من 3 لـ 10 خانات.");
    return;
  }

  const tx = db.transaction("memories", "readwrite");
  const store = tx.objectStore("memories");
  const req = store.getAll();

  req.onsuccess = () => {
    const items = req.result;
    items.forEach((item) => {
      const plainImg = CryptoJS.AES.decrypt(item.image, VAULT_PIN).toString(CryptoJS.enc.Utf8);
      const plainCap = CryptoJS.AES.decrypt(item.caption, VAULT_PIN).toString(CryptoJS.enc.Utf8);

      item.image = CryptoJS.AES.encrypt(plainImg, newPin).toString();
      item.caption = CryptoJS.AES.encrypt(plainCap, newPin).toString();
      store.put(item);
    });

    VAULT_PIN = newPin;
    localStorage.setItem("vault_pin", newPin);
    alert("تم تغيير الكود وإعادة تشفير كل الصور بنجاح! الكود الجديد: " + newPin);
  };
}

// 7. عرض الصورة بالحجم الكامل
function openModal(imgSrc, caption, date) {
  document.getElementById("modal-img").src = imgSrc;
  document.getElementById("modal-caption").textContent = caption;
  document.getElementById("modal-date").textContent = date;
  document.getElementById("modal").classList.add("open");
}

function closeModal() {
  document.getElementById("modal").classList.remove("open");
      }
