/**
 * Identificação enviada às fontes públicas. O contacto é opcional e vem do ambiente
 * (INGEST_CONTACT), para nenhum endereço pessoal ficar no código nem sair sem querer.
 */
const contact = process.env.INGEST_CONTACT?.trim();
export const USER_AGENT = `Mozilla/5.0 (compatible; open-data-ingest/1.0${contact ? `; ${contact}` : ""})`;
