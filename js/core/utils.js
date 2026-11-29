// Utilitaires partagés : XSS, Dates, Générateur MDP, Toast & Zone Image Ctrl+V

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function formatDate(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

export function generatePassword(length = 10) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export function showToast(message, type = "info") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

/**
 * Compresse un File/Blob image en DataURL JPEG légère pour Firestore
 */
export function compressImageFile(file, maxWidth = 850, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Lecture image impossible"));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format d'image invalide"));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const c2d = canvas.getContext("2d");
        c2d.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Transforme un conteneur en zone d'image Ctrl+V + Glisser-Déposer + Clic fichier
 * Retourne un objet { getValue(), setValue(dataUrl), clear(), destroy() }
 */
export function createImagePasteZone(containerEl, initialDataUrl = "", placeholderText = "Cliquez ici et faites Ctrl+V pour coller une image (ou glissez / cliquez)") {
  let currentDataUrl = initialDataUrl || "";

  containerEl.innerHTML = `
    <div class="paste-zone" tabindex="0">
      <input type="file" accept="image/*" class="paste-file-input hidden" />
      <div class="paste-preview ${currentDataUrl ? "" : "hidden"}">
        <img src="${escapeHtml(currentDataUrl)}" alt="Aperçu" />
        <button type="button" class="btn btn-danger btn-sm paste-clear-btn">Retirer l'image</button>
      </div>
      <div class="paste-placeholder ${currentDataUrl ? "hidden" : ""}">
        <strong>Ctrl+V</strong> pour coller une capture / image<br/>
        <span style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(placeholderText)}</span>
      </div>
    </div>
  `;

  const zone = containerEl.querySelector(".paste-zone");
  const fileInput = containerEl.querySelector(".paste-file-input");
  const previewWrap = containerEl.querySelector(".paste-preview");
  const previewImg = containerEl.querySelector(".paste-preview img");
  const placeholder = containerEl.querySelector(".paste-placeholder");
  const clearBtn = containerEl.querySelector(".paste-clear-btn");

  const setValue = (url) => {
    currentDataUrl = url || "";
    if (currentDataUrl) {
      previewImg.src = currentDataUrl;
      previewWrap.classList.remove("hidden");
      placeholder.classList.add("hidden");
    } else {
      previewImg.src = "";
      previewWrap.classList.add("hidden");
      placeholder.classList.remove("hidden");
    }
  };

  const handleFile = async (file) => {
    if (!file || !file.type.startsWith("image/")) {
      showToast("Veuillez coller ou sélectionner une image valide.", "error");
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      setValue(dataUrl);
      showToast("Image collée et prête !", "success");
    } catch (err) {
      console.error(err);
      showToast("Erreur lors du traitement de l'image.", "error");
    }
  };

  // Clic sur le placeholder -> ouvrir sélecteur de fichier (ou focus pour Ctrl+V)
  placeholder.addEventListener("click", () => {
    zone.focus();
  });
  placeholder.addEventListener("dblclick", () => {
    fileInput.click();
  });

  // Bouton choisir fichier discret si besoin
  const pickBtn = document.createElement("button");
  pickBtn.type = "button";
  pickBtn.className = "btn btn-secondary btn-sm";
  pickBtn.style.marginTop = "8px";
  pickBtn.textContent = "Ou choisir un fichier";
  pickBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  placeholder.appendChild(document.createElement("br"));
  placeholder.appendChild(pickBtn);

  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) {
      handleFile(fileInput.files[0]);
      fileInput.value = "";
    }
  });

  clearBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setValue("");
  });

  // Drag & Drop
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  // Ctrl+V sur la zone OU globalement sur la page tant que la zone existe dans le DOM
  const onPaste = (e) => {
    if (!document.body.contains(zone)) {
      window.removeEventListener("paste", onPaste);
      return;
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          handleFile(blob);
          break;
        }
      }
    }
  };
  window.addEventListener("paste", onPaste);

  return {
    getValue: () => currentDataUrl,
    setValue,
    clear: () => setValue(""),
    destroy: () => window.removeEventListener("paste", onPaste)
  };
}
