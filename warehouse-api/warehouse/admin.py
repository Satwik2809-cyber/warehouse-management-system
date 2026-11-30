from django.contrib import admin

from .models import Pallet, Shuttle, ShuttleOperation, StockMovement, WarehouseLocation

admin.site.register(WarehouseLocation)
admin.site.register(Pallet)
admin.site.register(StockMovement)
admin.site.register(Shuttle)
admin.site.register(ShuttleOperation)
