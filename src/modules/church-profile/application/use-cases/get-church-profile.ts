import type { ChurchProfile } from "../../domain/entities/church-profile";
import type { ChurchProfileRepository } from "../ports/church-profile-repository";

export class ChurchProfileNotConfiguredError extends Error {
  constructor() {
    super("The church profile has not been configured.");
    this.name = "ChurchProfileNotConfiguredError";
  }
}

export function createGetChurchProfile(
  repository: ChurchProfileRepository,
): () => Promise<ChurchProfile> {
  return async () => {
    const profile = await repository.get();

    if (!profile) {
      throw new ChurchProfileNotConfiguredError();
    }

    return profile;
  };
}
