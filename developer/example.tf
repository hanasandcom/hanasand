terraform {
  required_providers {
    hanasand = {
      source = "hanasand.com/hanasand/hanasand"
    }
  }
}
resource "hanasand_delivery" "app" {
  vm          = "my-app"
  branch      = "main"
  environment = "staging"
  port        = 3000
  health_path = "/ready"
}
