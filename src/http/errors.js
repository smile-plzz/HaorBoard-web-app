export class HttpError extends Error {
  /** @param {number} status @param {string} message @param {{fields?: object, code?: string}} [extra] */
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.fields = extra.fields;
    this.code = extra.code;
  }
}
