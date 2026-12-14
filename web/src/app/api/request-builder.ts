import {
  HttpContext,
  HttpHeaders,
  HttpParameterCodec,
  HttpParams,
  HttpRequest,
} from '@angular/common/http';

/**
 * Custom parameter codec to correctly handle the plus sign in parameter
 * values. See https://github.com/angular/angular/issues/18261
 */
class ParameterCodec implements HttpParameterCodec {
  encodeKey(key: string): string {
    return encodeURIComponent(key);
  }

  encodeValue(value: string): string {
    return encodeURIComponent(value);
  }

  decodeKey(key: string): string {
    return decodeURIComponent(key);
  }

  decodeValue(value: string): string {
    return decodeURIComponent(value);
  }
}
const parameterCodec = new ParameterCodec();

/**
 * Defines the options for appending a parameter
 */
interface ParameterOptions {
  style?: string;
  explode?: boolean;
}

const isPresent = (value: unknown): boolean => value !== null && value !== undefined;
const isObject = (value: unknown): value is object => value !== null && typeof value === 'object';
const entriesOf = (value: object): [string, unknown][] => Object.entries(value);

/**
 * Base class for a parameter
 */
abstract class Parameter {
  readonly options: Required<ParameterOptions>;

  constructor(
    public name: string,
    public value: unknown,
    options: ParameterOptions | undefined,
    defaultStyle: string,
    defaultExplode: boolean,
  ) {
    this.options = {
      style: options?.style ?? defaultStyle,
      explode: options?.explode ?? defaultExplode,
    };
  }

  serializeValue(value: unknown, separator = ','): string {
    const escaped = (v: unknown) =>
      this.serializeValue(v).split(separator).join(encodeURIComponent(separator));
    if (!isPresent(value)) {
      return '';
    }
    if (Array.isArray(value)) {
      return value.map(escaped).join(separator);
    }
    if (isObject(value)) {
      const parts: string[] = [];
      for (const [key, propVal] of entriesOf(value)) {
        if (!isPresent(propVal)) {
          continue;
        }
        if (this.options.explode) {
          parts.push(`${key}=${escaped(propVal)}`);
        } else {
          parts.push(key, escaped(propVal));
        }
      }
      return parts.join(separator);
    }
    return String(value);
  }
}

/**
 * A parameter in the operation path
 */
class PathParameter extends Parameter {
  constructor(name: string, value: unknown, options?: ParameterOptions) {
    super(name, value, options, 'simple', false);
  }

  append(path: string): string {
    const value = this.value ?? '';
    let prefix = this.options.style === 'label' ? '.' : '';
    const separator = this.options.explode ? prefix || ',' : ',';
    let serialized: string | undefined;
    if (this.options.style === 'matrix') {
      // The parameter name is just used as prefix, except in some cases...
      prefix = `;${this.name}=`;
      if (this.options.explode && isObject(value)) {
        prefix = ';';
        serialized = Array.isArray(value)
          ? // For arrays we have to repeat the name for each element
            value.map((v) => `${this.name}=${this.serializeValue(v, ';')}`).join(';')
          : // For objects we have to put each the key / value pairs
            this.serializeValue(value, ';');
      }
    }
    const result = prefix + (serialized ?? this.serializeValue(value, separator));
    // Replace both the plain variable and the corresponding variant taking in the prefix and explode into account
    return path
      .replace(`{${this.name}}`, result)
      .replace(`{${prefix}${this.name}${this.options.explode ? '*' : ''}}`, result);
  }

  override serializeValue(value: unknown, separator = ','): string {
    const result =
      typeof value === 'string'
        ? encodeURIComponent(value)
        : super.serializeValue(value, separator);
    return result.replace(/%3D/g, '=').replace(/%3B/g, ';').replace(/%2C/g, ',');
  }
}

/**
 * A parameter in the query
 */
class QueryParameter extends Parameter {
  constructor(name: string, value: unknown, options?: ParameterOptions) {
    super(name, value, options, 'form', true);
  }

  append(params: HttpParams): HttpParams {
    const value = this.value;
    if (Array.isArray(value)) {
      if (!this.options.explode) {
        const separator =
          this.options.style === 'spaceDelimited'
            ? ' '
            : this.options.style === 'pipeDelimited'
              ? '|'
              : ',';
        return params.append(this.name, this.serializeValue(value, separator));
      }
      for (const v of value) {
        params = params.append(this.name, this.serializeValue(v));
      }
    } else if (isObject(value)) {
      const present = entriesOf(value).filter(([, v]) => isPresent(v));
      if (this.options.style === 'deepObject') {
        // Append a parameter for each key, in the form `name[key]`
        for (const [key, v] of present) {
          params = params.append(`${this.name}[${key}]`, this.serializeValue(v));
        }
      } else if (this.options.explode) {
        // Append a parameter for each key without using the parameter name
        for (const [key, v] of present) {
          params = params.append(key, this.serializeValue(v));
        }
      } else {
        // Append a single parameter whose values are a comma-separated list of key,value,key,value...
        params = params.append(this.name, this.serializeValue(present.flat()));
      }
    } else if (isPresent(value)) {
      params = params.append(this.name, this.serializeValue(value));
    }
    return params;
  }
}

/**
 * A parameter in the HTTP request header
 */
class HeaderParameter extends Parameter {
  constructor(name: string, value: unknown, options?: ParameterOptions) {
    super(name, value, options, 'simple', false);
  }

  append(headers: HttpHeaders): HttpHeaders {
    if (!isPresent(this.value)) {
      return headers;
    }
    for (const v of Array.isArray(this.value) ? this.value : [this.value]) {
      headers = headers.append(this.name, this.serializeValue(v));
    }
    return headers;
  }
}

/**
 * Helper to build http requests from parameters
 */
export class RequestBuilder {
  private readonly pathParams = new Map<string, PathParameter>();
  private readonly queryParams = new Map<string, QueryParameter>();
  private readonly headerParams = new Map<string, HeaderParameter>();
  private bodyContent: unknown = null;
  private bodyContentType?: string;

  constructor(
    public rootUrl: string,
    public operationPath: string,
    public method: string,
  ) {}

  /**
   * Sets a path parameter
   */
  path(name: string, value: unknown, options?: ParameterOptions): void {
    this.pathParams.set(name, new PathParameter(name, value, options));
  }

  /**
   * Sets a query parameter
   */
  query(name: string, value: unknown, options?: ParameterOptions): void {
    this.queryParams.set(name, new QueryParameter(name, value, options));
  }

  /**
   * Sets a header parameter
   */
  header(name: string, value: unknown, options?: ParameterOptions): void {
    this.headerParams.set(name, new HeaderParameter(name, value, options));
  }

  /**
   * Sets the body content, along with the content type
   */
  body(value: unknown, contentType = 'application/json'): void {
    this.bodyContentType = value instanceof Blob ? value.type : contentType;
    if (this.bodyContentType === 'application/x-www-form-urlencoded' && isObject(value)) {
      // Handle URL-encoded data
      const pairs: string[] = [];
      for (const [key, val] of entriesOf(value)) {
        for (const v of Array.isArray(val) ? val : [val]) {
          const formValue = this.formDataValue(v);
          if (formValue !== null) {
            pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(formValue))}`);
          }
        }
      }
      this.bodyContent = pairs.join('&');
    } else if (this.bodyContentType === 'multipart/form-data') {
      // Handle multipart form data
      const formData = new FormData();
      if (isObject(value)) {
        for (const [key, val] of entriesOf(value)) {
          if (Array.isArray(val)) {
            for (const v of val) {
              const toAppend = this.formDataValue(v);
              if (toAppend !== null) {
                formData.append(key, toAppend);
              }
            }
          } else {
            const toAppend = this.formDataValue(val);
            if (toAppend !== null) {
              formData.set(key, toAppend);
            }
          }
        }
      }
      this.bodyContent = formData;
    } else {
      // The body is the plain content
      this.bodyContent = value;
    }
  }

  private formDataValue(value: unknown): string | Blob | null {
    if (!isPresent(value)) {
      return null;
    }
    if (value instanceof Blob) {
      return value;
    }
    if (isObject(value)) {
      return new Blob([JSON.stringify(value)], { type: 'application/json' });
    }
    return String(value);
  }

  /**
   * Builds the request with the current set parameters
   */
  build<T = unknown>(
    options: {
      /** Which content types to accept */
      accept?: string;

      /** The expected response type */
      responseType?: 'json' | 'text' | 'blob' | 'arraybuffer';

      /** Whether to report progress on uploads / downloads */
      reportProgress?: boolean;

      /** Allow passing HttpContext for HttpClient */
      context?: HttpContext;
    } = {},
  ): HttpRequest<T> {
    // Path parameters
    let path = this.operationPath;
    for (const pathParam of this.pathParams.values()) {
      path = pathParam.append(path);
    }
    const url = this.rootUrl + path;

    // Query parameters
    let httpParams = new HttpParams({ encoder: parameterCodec });
    for (const queryParam of this.queryParams.values()) {
      httpParams = queryParam.append(httpParams);
    }

    // Header parameters
    let httpHeaders = new HttpHeaders();
    if (options.accept) {
      httpHeaders = httpHeaders.append('Accept', options.accept);
    }
    for (const headerParam of this.headerParams.values()) {
      httpHeaders = headerParam.append(httpHeaders);
    }

    // Request content headers
    if (this.bodyContentType && !(this.bodyContent instanceof FormData)) {
      httpHeaders = httpHeaders.set('Content-Type', this.bodyContentType);
    }

    // Perform the request
    return new HttpRequest<T>(this.method.toUpperCase(), url, this.bodyContent as T, {
      params: httpParams,
      headers: httpHeaders,
      responseType: options.responseType,
      reportProgress: options.reportProgress,
      context: options.context,
    });
  }
}
