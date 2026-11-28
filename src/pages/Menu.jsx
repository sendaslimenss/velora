import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Container, Row, Col, Form, Button, Alert, Modal } from "react-bootstrap";
import { CATEGORIES, initialDishes } from "../data/initialData";
import {
  validateDishForm,
  validateImageFile,
  getSafeImageSrc,
} from "../utils/validation";
import SearchBar from "../components/SearchBar";
import DishCard from "../components/DishCard";
import ConfirmModal from "../components/ConfirmModal";

const PRESET_IMAGES = initialDishes.slice(0, 6).map((d) => ({
  label: d.nom,
  src: d.image,
}));

const readAndCompressImage = (file) =>
  new Promise((resolve, reject) => {
    const fileCheck = validateImageFile(file);
    if (!fileCheck.valid) {
      reject(new Error(fileCheck.error));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const MAX_WIDTH = 900;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () =>
        reject(new Error("Impossible de décoder ce fichier image."));
      img.src = event.target.result;
    };
    reader.onerror = () =>
      reject(new Error("Erreur lors de la lecture du fichier."));
    reader.readAsDataURL(file);
  });

export default function Menu({ dishes, updateDish, deleteDish }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get("categorie");
  const fileInputRef = useRef(null);
  const editLockRef = useRef(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(
    CATEGORIES.includes(initialCategory) ? initialCategory : "Toutes"
  );
  const [feedback, setFeedback] = useState(null);
  const [dishToDelete, setDishToDelete] = useState(null);

  const [editingDish, setEditingDish] = useState(null);
  const [editForm, setEditForm] = useState({
    nom: "",
    categorie: CATEGORIES[1],
    description: "",
    prix: "",
    stock: "",
    image: "",
  });
  const [editFileName, setEditFileName] = useState("");
  const [editErrors, setEditErrors] = useState({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  useEffect(() => {
    const paramCat = searchParams.get("categorie");
    if (paramCat && CATEGORIES.includes(paramCat)) {
      setSelectedCategory(paramCat);
    }
  }, [searchParams]);

  const handleCategoryChange = (category) => {
    setSelectedCategory(category);
    if (category === "Toutes") {
      setSearchParams({});
    } else {
      setSearchParams({ categorie: category });
    }
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedCategory("Toutes");
    setSearchParams({});
  };

  const requestDeleteDish = (dishId) => {
    const target = dishes.find((d) => d.id === dishId);
    if (!target) return;
    setDishToDelete(target);
  };

  const confirmDeleteDish = () => {
    if (!dishToDelete) return;
    deleteDish(dishToDelete.id);
    setFeedback({
      type: "success",
      text: `Le plat « ${dishToDelete.nom} » a été supprimé du menu.`,
    });
    setDishToDelete(null);
  };

  const handleOpenEdit = (dish) => {
    editLockRef.current = false;
    setIsSavingEdit(false);
    setEditingDish(dish);
    setEditForm({
      nom: dish.nom,
      categorie: dish.categorie,
      description: dish.description,
      prix: String(dish.prix),
      stock: String(dish.stock),
      image: dish.image,
    });
    setEditFileName("");
    setEditErrors({});
  };

  const handleCloseEdit = () => {
    editLockRef.current = false;
    setIsSavingEdit(false);
    setEditingDish(null);
    setEditFileName("");
    setEditErrors({});
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));

    if (name === "image") {
      setEditFileName("");
    }

    if (editErrors[name]) {
      setEditErrors((prev) => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  };

  const handleEditFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const dataUrl = await readAndCompressImage(file);
      setEditForm((prev) => ({ ...prev, image: dataUrl }));
      setEditFileName(file.name);
      if (editErrors.image) {
        setEditErrors((prev) => {
          const updated = { ...prev };
          delete updated.image;
          return updated;
        });
      }
    } catch (err) {
      setEditErrors((prev) => ({ ...prev, image: err.message }));
    } finally {
      e.target.value = "";
    }
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!editingDish || editLockRef.current || isSavingEdit) return;

    const validation = validateDishForm(editForm);
    if (!validation.isValid) {
      setEditErrors(validation.errors);
      return;
    }

    editLockRef.current = true;
    setIsSavingEdit(true);

    const result = updateDish({
      id: editingDish.id,
      ...validation.sanitized,
    });

    if (result && result.ok === false) {
      setEditErrors(result.errors || {});
      editLockRef.current = false;
      setIsSavingEdit(false);
      return;
    }

    setFeedback({
      type: "success",
      text:
        result?.message ||
        `Le plat « ${validation.sanitized.nom} » a été mis à jour.`,
    });
    handleCloseEdit();
  };

  const filteredDishes = dishes.filter((dish) => {
    const matchesCategory =
      selectedCategory === "Toutes" || dish.categorie === selectedCategory;
    const matchesSearch = dish.nom
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const outOfStockCount = dishes.filter(
    (d) => !d.disponible || Number(d.stock) <= 0
  ).length;

  return (
    <Container fluid className="velora-page velora-shell">
      <div className="velora-page-header">
        <div>
          <span className="velora-eyebrow velora-reveal-1">
            GESTION DE LA CARTE
          </span>
          <h1 className="velora-page-title velora-reveal-2">
            Menu Gastronomique
          </h1>
          <p className="velora-page-subtitle velora-reveal-3">
            {dishes.length} plat{dishes.length > 1 ? "s" : ""} référencé
            {dishes.length > 1 ? "s" : ""} • {outOfStockCount} en rupture de
            stock
          </p>
        </div>

        <Button
          as={Link}
          to="/ajouter"
          className="velora-btn velora-btn-gold velora-reveal-3"
        >
          + Nouveau Plat
        </Button>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type === "error" ? "danger" : "success"}
          dismissible
          onClose={() => setFeedback(null)}
          className={`velora-feedback-banner ${
            feedback.type === "error" ? "is-error" : "is-success"
          }`}
        >
          {feedback.text}
        </Alert>
      )}

      {/* Combined Filters: SearchBar + React-Bootstrap Form.Select */}
      <Row className="velora-toolbar g-3 align-items-center mb-4">
        <Col md={7} lg={8}>
          <SearchBar
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Rechercher un plat par nom (ex: Lobster, Truffle...)"
          />
        </Col>
        <Col md={5} lg={4}>
          <Form.Select
            value={selectedCategory}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="velora-input"
            aria-label="Filtrer par catégorie"
          >
            <option value="Toutes">Toutes les catégories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Form.Select>
        </Col>
      </Row>

      {filteredDishes.length > 0 ? (
        <Row className="g-4">
          {filteredDishes.map((dish) => (
            <Col key={dish.id} xs={12} md={6} lg={4}>
              <DishCard
                dish={dish}
                onEdit={handleOpenEdit}
                onDelete={requestDeleteDish}
              />
            </Col>
          ))}
        </Row>
      ) : (
        <div className="velora-empty-state">
          <div className="velora-empty-icon" aria-hidden="true">
            ✦
          </div>
          <h3>Aucun plat trouvé</h3>
          <p>
            Aucune création ne correspond à votre recherche
            {searchTerm ? ` « ${searchTerm} »` : ""}
            {selectedCategory !== "Toutes"
              ? ` dans la catégorie « ${selectedCategory} »`
              : ""}
            .
          </p>
          <Button
            type="button"
            className="velora-btn velora-btn-outline"
            onClick={handleResetFilters}
          >
            Réinitialiser les filtres
          </Button>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(dishToDelete)}
        eyebrow="SUPPRESSION DU MENU"
        title="Confirmer la suppression"
        message={
          dishToDelete
            ? `Voulez-vous vraiment retirer « ${dishToDelete.nom} » de la carte VELORA ? Cette action est irréversible.`
            : ""
        }
        confirmLabel="Supprimer le plat"
        onConfirm={confirmDeleteDish}
        onCancel={() => setDishToDelete(null)}
      />

      <Modal
        show={Boolean(editingDish)}
        onHide={handleCloseEdit}
        size="lg"
        centered
        contentClassName="velora-modal-card"
      >
        {editingDish && (
          <>
            <Modal.Header closeButton className="velora-modal-header border-0">
              <div>
                <span className="velora-eyebrow mb-1">ÉDITION DU PLAT</span>
                <Modal.Title className="velora-modal-title">
                  Modifier « {editingDish.nom} »
                </Modal.Title>
              </div>
            </Modal.Header>

            <Modal.Body>
              <Form onSubmit={handleEditSubmit} noValidate>
                <Row className="g-3">
                  <Col md={7}>
                    <Form.Group controlId="edit-nom">
                      <Form.Label className="velora-label">
                        Nom du plat *
                      </Form.Label>
                      <Form.Control
                        type="text"
                        name="nom"
                        maxLength={80}
                        isInvalid={Boolean(editErrors.nom)}
                        className="velora-input"
                        value={editForm.nom}
                        onChange={handleEditChange}
                      />
                      <Form.Control.Feedback type="invalid" className="velora-error-msg">
                        {editErrors.nom}
                      </Form.Control.Feedback>
                    </Form.Group>
                  </Col>

                  <Col md={5}>
                    <Form.Group controlId="edit-categorie">
                      <Form.Label className="velora-label">
                        Catégorie *
                      </Form.Label>
                      <Form.Select
                        name="categorie"
                        isInvalid={Boolean(editErrors.categorie)}
                        className="velora-input"
                        value={editForm.categorie}
                        onChange={handleEditChange}
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </Form.Select>
                      <Form.Control.Feedback type="invalid" className="velora-error-msg">
                        {editErrors.categorie}
                      </Form.Control.Feedback>
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="edit-description">
                      <Form.Label className="velora-label">
                        Description *
                      </Form.Label>
                      <Form.Control
                        as="textarea"
                        name="description"
                        rows={3}
                        maxLength={500}
                        isInvalid={Boolean(editErrors.description)}
                        className="velora-input"
                        value={editForm.description}
                        onChange={handleEditChange}
                      />
                      <Form.Control.Feedback type="invalid" className="velora-error-msg">
                        {editErrors.description}
                      </Form.Control.Feedback>
                    </Form.Group>
                  </Col>

                  <Col md={6}>
                    <Form.Group controlId="edit-prix">
                      <Form.Label className="velora-label">
                        Prix (DT) *
                      </Form.Label>
                      <Form.Control
                        type="number"
                        name="prix"
                        min="0.5"
                        max="10000"
                        step="0.5"
                        isInvalid={Boolean(editErrors.prix)}
                        className="velora-input"
                        value={editForm.prix}
                        onChange={handleEditChange}
                      />
                      <Form.Control.Feedback type="invalid" className="velora-error-msg">
                        {editErrors.prix}
                      </Form.Control.Feedback>
                    </Form.Group>
                  </Col>

                  <Col md={6}>
                    <Form.Group controlId="edit-stock">
                      <Form.Label className="velora-label">
                        Stock disponible *
                      </Form.Label>
                      <Form.Control
                        type="number"
                        name="stock"
                        min="0"
                        max="9999"
                        step="1"
                        isInvalid={Boolean(editErrors.stock)}
                        className="velora-input"
                        value={editForm.stock}
                        onChange={handleEditChange}
                      />
                      <Form.Control.Feedback type="invalid" className="velora-error-msg">
                        {editErrors.stock}
                      </Form.Control.Feedback>
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="edit-image">
                      <Form.Label className="velora-label">
                        Visuel du plat (Fichier local ou URL) *
                      </Form.Label>

                      <div className="velora-upload-row">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                          className="d-none"
                          onChange={handleEditFileUpload}
                        />
                        <Button
                          type="button"
                          className="velora-upload-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Parcourir les fichiers
                        </Button>

                        <Form.Control
                          type="text"
                          name="image"
                          isInvalid={Boolean(editErrors.image)}
                          className="velora-input"
                          placeholder="Ou collez l'adresse URL d'une image..."
                          value={
                            editForm.image.startsWith("data:image/")
                              ? ""
                              : editForm.image
                          }
                          onChange={handleEditChange}
                        />
                      </div>

                      {editFileName && (
                        <div className="velora-upload-filename">
                          Fichier importé : <strong>{editFileName}</strong>
                        </div>
                      )}

                      {editForm.image && (
                        <div className="velora-modal-img-preview">
                          <img
                            src={getSafeImageSrc(
                              editForm.image,
                              PRESET_IMAGES[0].src
                            )}
                            alt="Aperçu du plat"
                          />
                        </div>
                      )}

                      {editErrors.image && (
                        <div className="velora-error-msg d-block">{editErrors.image}</div>
                      )}

                      <div className="velora-preset-box">
                        <span className="velora-preset-label">
                          Ou sélectionnez une photographie de la collection VELORA :
                        </span>
                        <div className="velora-preset-grid">
                          {PRESET_IMAGES.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              className={`velora-preset-btn ${
                                editForm.image === preset.src ? "active" : ""
                              }`}
                              onClick={() => {
                                setEditForm((prev) => ({
                                  ...prev,
                                  image: preset.src,
                                }));
                                setEditFileName("");
                                if (editErrors.image) {
                                  setEditErrors((prev) => {
                                    const updated = { ...prev };
                                    delete updated.image;
                                    return updated;
                                  });
                                }
                              }}
                            >
                              <img src={preset.src} alt={preset.label} />
                              <span>{preset.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </Form.Group>
                  </Col>

                  <Col xs={12} className="pt-2 d-flex justify-content-end gap-2 flex-wrap">
                    <Button
                      type="button"
                      className="velora-btn velora-btn-outline"
                      onClick={handleCloseEdit}
                    >
                      Annuler
                    </Button>
                    <Button
                      type="submit"
                      className="velora-btn velora-btn-gold"
                      disabled={isSavingEdit}
                    >
                      {isSavingEdit
                        ? "Enregistrement..."
                        : "Enregistrer les modifications"}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Modal.Body>
          </>
        )}
      </Modal>
    </Container>
  );
}