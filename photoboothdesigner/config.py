from pydantic import BaseModel, Field
from pydantic_settings import SettingsConfigDict

from photobooth import CONFIG_PATH
from photobooth.services.config.baseconfig import BaseConfig


class Common(BaseModel):

    plugin_enabled: bool = Field(
        default=True,
        description="Photobooth Designer aktivieren"
    )


class PhotoboothDesignerConfig(BaseConfig):

    model_config = SettingsConfigDict(
        title="Photobooth Designer",
        json_file=f"{CONFIG_PATH}photoboothdesigner.json"
    )

    common: Common = Field(default_factory=Common)
