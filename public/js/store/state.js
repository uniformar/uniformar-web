import { loadCart } from "./cart.js";
import { loadFavorites } from "./favorites.js";

export const storeState = {
  config: {},
  products: [],
  categorias: [],
  filtered: [],
  selected: null,
  selTalle: null,
  galleryIndex: 0,
  showSizeGuide: false,
  lightboxOpen: false,
  cart: loadCart(),
  favorites: loadFavorites(),
  filters: {
    q: "",
    talle: "",
    cat: "",
    color: "",
    tela: "",
    orden: "orden",
    soloOfertas: false,
    soloFavoritos: false,
    incluirAgotados: false
  }
};

export function resetFiltersState() {
  storeState.filters = {
    q: "",
    talle: "",
    cat: "",
    color: "",
    tela: "",
    orden: "orden",
    soloOfertas: false,
    soloFavoritos: false,
    incluirAgotados: false
  };
}
