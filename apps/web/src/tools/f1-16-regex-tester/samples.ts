export const F116_SAMPLE_PATTERN = '(?<fecha>\\d{4}-\\d{2}-\\d{2})\\s+\\[(?<nivel>INFO|WARN|ERROR)\\]\\s+ticket=(?<id>TK-\\d+)';
export const F116_SAMPLE_FLAGS = 'gm';
export const F116_SAMPLE_TEXT = `2026-12-19 [INFO] ticket=TK-1042 operacion=inicio
2026-12-19 [WARN] ticket=TK-1049 operacion=reintento
2026-12-19 [ERROR] ticket=TK-1055 operacion=timeout`;
export const F116_SAMPLE_REPLACEMENT = '$<id> ($<nivel> @ $<fecha>)';
