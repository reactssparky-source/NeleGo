import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Trash2 } from "lucide-react";
import { t } from "../i18n";

export default function PhotoField() {
  const picker = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const [photo, setPhoto] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  function clear() {
    version.current++;
    if (picker.current) {
      picker.current.value = "";
      picker.current.setCustomValidity("");
    }
    setPhoto("");
    setError("");
    setPending(false);
  }
  async function prepare(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget,
      file = input.files?.[0];
    if (!file) return;
    const request = ++version.current;
    setPending(true);
    setError("");
    setPhoto("");
    input.setCustomValidity(t("Please wait for the preview.", "ಚಿತ್ರ ಸಿದ್ಧವಾಗುವವರೆಗೆ ಕಾಯಿರಿ."));
    let bitmap: ImageBitmap | undefined;
    try {
      if (
        !["image/png", "image/webp", "image/jpeg"].includes(file.type) ||
        file.size > 15 * 1024 * 1024
      )
        throw Error();
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const scale = Math.min(1, 1440 / Math.max(bitmap.height, bitmap.width));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw Error();
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", 0.83);
      if (!jpeg.startsWith("data:image/jpeg;") || jpeg.length > 2796226) throw Error();
      if (request !== version.current) return;
      setPhoto(jpeg);
      input.setCustomValidity("");
    } catch {
      if (request !== version.current) return;
      const message = t(
        "We couldn’t read this photo. Choose a JPG, PNG or WebP up to 15 MB, or remove it to continue.",
        "ಈ ಚಿತ್ರವನ್ನು ಓದಲಾಗಲಿಲ್ಲ. 15 MB ಒಳಗಿನ JPG, PNG ಅಥವಾ WebP ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಚಿತ್ರ ತೆಗೆದುಹಾಕಿ.",
      );
      input.setCustomValidity(message);
      setError(message);
    } finally {
      bitmap?.close();
      if (request === version.current) setPending(false);
    }
  }
  return (
    <div className="photo-box">
      <label className="pick-picture">
        <Camera size={19} />
        {photo
          ? t("Replace photo", "ಚಿತ್ರ ಬದಲಿಸಿ")
          : t("Add a photo (optional)", "ಚಿತ್ರ ಸೇರಿಸಿ (ಐಚ್ಛಿಕ)")}
        <input
          type="file"
          ref={picker}
          accept="image/jpeg,image/png,image/webp"
          aria-describedby="photo-help"
          onChange={prepare}
        />
      </label>
      <small id="photo-help">
        {t(
          "One JPG, PNG or WebP up to 15 MB. Avoid faces and private details. Only you and NeleGo editors can view it. Location metadata is removed.",
          "15 MB ಒಳಗಿನ ಒಂದು JPG, PNG ಅಥವಾ WebP ಚಿತ್ರ. ಮುಖಗಳು ಮತ್ತು ಖಾಸಗಿ ವಿವರಗಳನ್ನು ತಪ್ಪಿಸಿ. ನಿಮಗೆ ಮತ್ತು ನೆಲೆಗೋ ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಚಿತ್ರದ ಸ್ಥಳದ ಮಾಹಿತಿಯನ್ನು ತೆಗೆದುಹಾಕುತ್ತೇವೆ.",
        )}
      </small>
      {pending && <p role="status">{t("Preparing preview…", "ಚಿತ್ರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…")}</p>}
      {error && <p role="alert">{error}</p>}
      {photo && (
        <>
          <img src={photo} alt={t("Your photo before sending", "ಕಳುಹಿಸುವ ಮುನ್ನ ನಿಮ್ಮ ಚಿತ್ರ")} />
          <input type="hidden" name="photo" value={photo} />
        </>
      )}
      {(photo || error || pending) && (
        <button type="button" className="remove-photo" onClick={clear}>
          <Trash2 size={15} />
          {t("Remove photo", "ಚಿತ್ರ ತೆಗೆದುಹಾಕಿ")}
        </button>
      )}
    </div>
  );
}
