/** Raised for invalid configuration or input. Messages are safe to show to organizers. */
export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineError';
  }
}
