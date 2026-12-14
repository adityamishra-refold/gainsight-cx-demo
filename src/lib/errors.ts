export interface ErrorDetail {
  field?: string;
  code: string;
  message: string;
  record_index?: number;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: ErrorDetail[],
  ) {
    super(message);
  }

  toJSON() {
    return { error: { code: this.code, message: this.message, details: this.details ?? [] } };
  }
}

export function validationError(details: ErrorDetail[]): ApiError {
  const code = details.length === 1 ? details[0].code : 'validation_failed';
  const message =
    details.length === 1 ? details[0].message : `${details.length} fields failed validation: ${details.map((d) => d.field).join(', ')}`;
  return new ApiError(422, code, message, details);
}
