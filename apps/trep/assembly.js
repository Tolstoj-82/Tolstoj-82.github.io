function escapeAssembly(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightAssemblyInstruction(text) {
  const escaped = escapeAssembly(text);
  const split = escaped.match(/^(\S+)(.*)$/);
  if (!split) return escaped;
  let operands = split[2]
    .replace(/(\$[0-9A-F]+|\b[0-9]+\b)/g, '<span class="asm-number">$1</span>')
    .replace(/\b(af|bc|de|hl|sp|a|b|c|d|e|h|l|nz|nc|z)\b/gi, '<span class="asm-register">$1</span>');
  return `<span class="asm-mnemonic">${split[1]}</span>${operands}`;
}

function highlightAssemblySource(source) {
  return source.split("\n").map(line => {
    if (line.startsWith(";")) return '<span class="asm-comment">' + escapeAssembly(line) + '</span>';
    if (line.endsWith(":")) return '<span class="asm-label">' + escapeAssembly(line) + '</span>';
    const instruction = line.trimStart();
    return line.slice(0, line.length - instruction.length) + highlightAssemblyInstruction(instruction);
  }).join("\n");
}
