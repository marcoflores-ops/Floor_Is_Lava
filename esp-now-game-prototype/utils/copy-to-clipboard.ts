export const copyToClipboard = (text: string) => {
  if (navigator.clipboard && window.isSecureContext) {
    // API Portapapeles moderna
    return navigator.clipboard.writeText(text).catch((err) => {
      console.error("Error al copiar al portapapeles:", err)
    })
  } else {
    // Fallback para navegadores antiguos o contextos no seguros
    const textArea = document.createElement("textarea")
    textArea.value = text
    textArea.style.position = "fixed"
    textArea.style.left = "-9999px"
    textArea.style.top = "0"
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()
    return new Promise<void>((resolve, reject) => {
      try {
        document.execCommand("copy")
        textArea.remove()
        resolve()
      } catch (err) {
        console.error("Error al copiar al portapapeles:", err)
        textArea.remove()
        reject(err)
      }
    })
  }
}
