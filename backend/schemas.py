from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str
    language: str = "en"


class LanguageUpdateRequest(BaseModel):
    language: str


class CsvUploadRequest(BaseModel):
    building_id: int = 1
    filename: str
    csv_content: str


class SimulatedReadingRequest(BaseModel):
    building_id: int = 1
    power_kw: float
    reactive_kvar: float
    voltage_v: float
    power_factor: float


class CalibrationRequest(BaseModel):
    building_id: int
    category: str
    submeter_kw: float
    nilm_estimated_kw: float
    notes: Optional[str] = None


class QrCheckoutRequest(BaseModel):
    room_id: int
    checked_out_by: Optional[str] = None


class ManualOccupancyRequest(BaseModel):
    room_id: int
    occupancy_state: str  # "Occupied" | "Empty" | "Clear"


class AlertStatusUpdateRequest(BaseModel):
    status: str  # Acknowledged | Escalated | False alarm
    reason: Optional[str] = None


class CorrectiveActionRequest(BaseModel):
    room_state_verified: str  # Occupied | Empty | Inspection Required
    action_taken: str
    notes: Optional[str] = None
    request_controller_shutdown: bool = False
    controller_confirmed: bool = False


class PumpAcknowledgeRequest(BaseModel):
    pump_name: str
    maintenance_note: str


class DemoScenarioRequest(BaseModel):
    scenario: str  # scenario_1 | scenario_2 | scenario_3 | pump_fault


class UserCreateRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str
    language: str = "en"
    assigned_room_ids: List[int] = Field(default_factory=list)


class UserUpdateRequest(BaseModel):
    role: Optional[str] = None
    language: Optional[str] = None
    is_active: Optional[int] = None
    assigned_room_ids: Optional[List[int]] = None


class SettingsUpdateRequest(BaseModel):
    updates: dict


class BuildingCreateRequest(BaseModel):
    building_name: str
    code: str
    floors: int = 3
    meter_id: str


class RoomCreateRequest(BaseModel):
    building_id: int
    room_number: str
    floor: int = 1
    room_type: str = "Lecture Hall"
    rated_ac_w: float = 3000
    rated_lights_w: float = 600
    rated_lab_w: float = 0
    has_mmwave: int = 1
    has_controller: int = 1


class FeederControlRequest(BaseModel):
    category: str  # ac | lights | lab
    state: str  # ON | OFF


class FanMitigationRequest(BaseModel):
    room_number: str = "LH-204"
    mode: str  # cutoff | dispatch


class PumpControlRequest(BaseModel):
    pump_id: str  # sump_1 | borewell_2
    mode: str  # START | STOP | SOLAR-AUTO


class ProtectionControlRequest(BaseModel):
    dry_run_protection: Optional[bool] = None
    under_voltage_protection: Optional[bool] = None
    safe_limit_kw: Optional[float] = None


class CampusMapTickRequest(BaseModel):
    building_id: Optional[int] = None
    anomaly_type: Optional[str] = None  # wastage | critical


class CampusMapResolveRequest(BaseModel):
    action_taken: str = "Verified and resolved anomaly from Live Campus Energy Map"
