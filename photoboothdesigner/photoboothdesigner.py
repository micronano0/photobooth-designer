import logging

from photobooth.plugins import hookimpl
from photobooth.plugins.base_plugin import BasePlugin

from .config import PhotoboothDesignerConfig

logger = logging.getLogger(__name__)


class Photoboothdesigner(BasePlugin[PhotoboothDesignerConfig]):

    def __init__(self):
        super().__init__()
        self._config = PhotoboothDesignerConfig()

    @hookimpl
    def photobooth_plugin_config(self):
        return PhotoboothDesignerConfig

    @hookimpl
    def photobooth_plugin_loaded(
        self, config: PhotoboothDesignerConfig
    ):
        self._config = config
        logger.info("[PhotoboothDesigner] Konfiguration geladen.")

    @hookimpl
    def start(self):
        if not self._config.common.plugin_enabled:
            logger.info("[PhotoboothDesigner] Deaktiviert.")
            return

        logger.info("[PhotoboothDesigner] v0.12.2 gestartet.")

    @hookimpl
    def stop(self):
        logger.info("[PhotoboothDesigner] Gestoppt.")
