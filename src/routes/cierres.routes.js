import { Router } from 'express';
import controller from '../controllers/cierres.controller.js';
import autenticar from '../middlewares/usuarioAutenticado.js';

const router = Router();

router.get('/hu5', autenticar, controller.listar);
router.get('/hu5/resumen', autenticar, controller.resumen);
router.get('/:codigo/hu5', autenticar, controller.detalle);
router.put('/:codigo/hu5/borrador', autenticar, controller.borrador);
router.post('/:codigo/hu5/cierre', autenticar, controller.cerrar);
router.post('/:codigo/hu5/materiales', autenticar, controller.crearMaterial);
router.put('/:codigo/hu5/materiales/:id', autenticar, controller.editarMaterial);
router.delete('/:codigo/hu5/materiales/:id', autenticar, controller.eliminarMaterial);

export default router;
