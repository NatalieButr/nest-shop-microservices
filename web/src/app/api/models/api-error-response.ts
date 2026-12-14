export interface ApiErrorResponse {
  /**
   * HTTP status text, e.g. "Conflict".
   */
  error?: string;

  /**
   * A message, or a list of validation messages for 400.
   */
  message: string | string[];
  statusCode: number;
}
