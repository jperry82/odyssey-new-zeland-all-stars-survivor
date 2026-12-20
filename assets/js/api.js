
/**
 * Odyssey Survivor
 * Shared API Client
 *
 * Public connectivity testing only.
 */

import { CONFIG } from "./config.js";


export class SurvivorAPI {

  static async request(action) {

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      CONFIG.API_TIMEOUT
    );

    try {

      const url = new URL(CONFIG.API_URL);

      url.searchParams.set("action", action);

      const response = await fetch(url.toString(), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        redirect: "follow",
        signal: controller.signal
      });

      if (!response.ok) {

        throw new Error(
          `HTTP error: ${response.status}`
        );

      }

      const result = await response.json();

      if (!result.success) {

        throw new Error(
          result.message || "API request failed."
        );

      }

      return result;

    } catch (error) {

      if (error.name === "AbortError") {

        throw new Error("API request timed out.");

      }

      throw error;

    } finally {

      clearTimeout(timeout);

    }

  }


  static async healthCheck() {

    return this.request("health");

  }

}

