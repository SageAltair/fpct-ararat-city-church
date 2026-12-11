import type { ChurchProfile } from "../../domain/entities/church-profile";

export interface ChurchProfileRepository {
  get(): Promise<ChurchProfile | null>;
}
